"""Track physical landmarks on the visible WebKitGTK window while the unmodified game runs."""
import argparse
import ctypes as C
import ctypes.util
import hashlib
import json
import mimetypes
import os
from pathlib import Path
import re
import time
from urllib.parse import unquote, urlsplit

import gi
gi.require_version('Gtk','3.0')
from gi import _gi
from gi.repository import Gtk, Gdk, GLib
import numpy as np
from PIL import Image

P=C.c_void_p
S=C.c_char_p
I=C.c_int
U=C.c_uint
CB=C.CFUNCTYPE(None,P,P,P)
SCHEME=C.CFUNCTYPE(None,P,P)
def library(name):
    return C.CDLL(ctypes.util.find_library(name))
def method(lib,name,ret,*a):
    f=getattr(lib,name);f.restype=ret;f.argtypes=a;return f
wk=library('webkit2gtk-4.1')
jsc=library('javascriptcoregtk-4.1')
gio=library('gio-2.0')
glib=library('glib-2.0')
gob=library('gobject-2.0')
x11=library('X11')
xt=library('Xtst')
new_view=method(wk,'webkit_web_view_new',P)
context=method(wk,'webkit_web_view_get_context',P,P)
registry=method(wk,'webkit_web_context_register_uri_scheme',None,P,S,SCHEME,P,P)
request_uri=method(wk,'webkit_uri_scheme_request_get_uri',S,P)
reply_uri=method(wk,'webkit_uri_scheme_request_finish',None,P,P,C.c_int64,S)
view_manager=method(wk,'webkit_web_view_get_user_content_manager',P,P)
make_script=method(wk,'webkit_user_script_new',P,S,I,I,P,P)
add_script=method(wk,'webkit_user_content_manager_add_script',None,P,P)
drop_script=method(wk,'webkit_user_script_unref',None,P)
remove_scripts=method(wk,'webkit_user_content_manager_remove_all_scripts',None,P)
uri_load=method(wk,'webkit_web_view_load_uri',None,P,S)
eval_js=method(wk,'webkit_web_view_evaluate_javascript',None,P,S,C.c_ssize_t,S,S,P,CB,P)
end_js=method(wk,'webkit_web_view_evaluate_javascript_finish',P,P,P,C.POINTER(P))
to_string=method(jsc,'jsc_value_to_string',P,P)
free=method(glib,'g_free',None,P)
file_new=method(gio,'g_file_new_for_path',P,S)
stream_new=method(gio,'g_file_read',P,P,P,P)
empty_stream=method(gio,'g_memory_input_stream_new',P)
unref=method(gob,'g_object_unref',None,P)
open_x=method(x11,'XOpenDisplay',P,S)
move_x=method(xt,'XTestFakeMotionEvent',I,P,I,I,I,C.c_ulong)
button_x=method(xt,'XTestFakeButtonEvent',I,P,U,I,C.c_ulong)
sync_x=method(x11,'XSync',I,P,I)
loop=GLib.MainContext.default()

def pump(seconds):
    until=time.monotonic()+seconds
    while True:
        while loop.pending():loop.iteration(False)
        if time.monotonic()>=until:return
        time.sleep(.003)

class Game:
    def __init__(self,web,locale,reduce,legacy,initial=None,store_owned=False,size=(390,844),save=None):
        self.store_owned=store_owned
        self.web=web.resolve()
        self.missing=[];self.requests=0;self.external=[];self.locale=locale;self.legacy=legacy
        settings=Gtk.Settings.get_default()
        settings.set_property('gtk-enable-animations',not reduce)
        self.window=Gtk.Window(); self.window.set_decorated(False)
        self.scale=self.window.get_scale_factor()
        self.window.set_default_size(*size);self.window.move(0,0)
        self.raw=new_view();self.view=_gi.pygobject_new_full(self.raw,False)
        resource_started=C.CFUNCTYPE(None,P,P,P,P)
        @resource_started
        def audit_request(view,resource,request,user_data):
            address=wk.webkit_uri_request_get_uri(request)
            url=address.decode() if address else ''
            if urlsplit(url).scheme in ('http','https','ws','wss'):
                self.external.append(url)
        self.audit_request=audit_request
        method(wk,'webkit_uri_request_get_uri',S,P)
        signal=method(gob,'g_signal_connect_data',C.c_ulong,P,S,P,P,P,I)
        signal(self.raw,b'resource-load-started',C.cast(audit_request,P),None,None,0)
        self.window.add(self.view)
        @SCHEME
        def serve(request,_):
            uri=urlsplit(request_uri(request).decode())
            path=(self.web/unquote(uri.path).lstrip('/')).resolve()
            self.requests+=1
            if uri.hostname!='localhost' or self.web not in path.parents or not path.is_file():
                self.missing.append(uri.path);s=empty_stream();reply_uri(request,s,0,b'text/plain');unref(s);return
            gfile=file_new(os.fsencode(path));stream=stream_new(gfile,None,None);unref(gfile)
            mime=mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
            reply_uri(request,stream,path.stat().st_size,mime.encode());unref(stream)
        self.serve=serve;registry(context(self.raw),b'scarlet',self.serve,None,None)
        self.x=open_x(None)
        self.window.show_all();pump(.15)
        self.settings_seed=initial or ({'version':1,'locale':locale,'haptics':False,'sound':False,'assist':False,'reducedFlash':True,'reducedMotion':True} if legacy else None)
        self.seed=self.settings_seed and {'skies.settings.v1':json.dumps(self.settings_seed)} or {}
        self.seed['skies.progress.v1']=json.dumps(save or {'version':1,'introSeen':False,'wins':{}})
        self.load()

    def load(self):
        # Extract the original native user script; provide a test host for its one Swift message function.
        host=(self.web.parent/'App/GameHost.swift').read_text()
        bootstrap=re.search(r'let bridge = """(.*?)"""',host,re.S).group(1)
        bootstrap=bootstrap.replace(r'\(save.initialJSON)',json.dumps(self.seed))
        # Preserve the shipping bootstrap, substituting only the Swift message target.
        bridge_pattern = r"window\.webkit\.messageHandlers\.(?:skiesStore|skiesGame)\.postMessage"
        bootstrap, substitutions = re.subn(bridge_pattern, 'window.__sendToQAHost', bootstrap)
        assert substitutions == 1 and 'save.initialJSON' not in bootstrap
        transport = """window.__sendToQAHost=async ({action,...args})=>{
            if(action==='save'){window.__hostSaves[args.key]=args.raw;return true;}
            if(action==='feedback')return true;
            if(action==='leaderboard'){
                window.__boardRequests.push(args);
                return window.__boardResponse || (args.score==null?'shown':'posted');
            }
            window.__storeRequests.push(action);
            if(action==='status'||action==='restore')return {state:'ready',owned:window.__storeOwned,price:'$2.99'};
            if(action==='purchase')return {state:'cancelled',owned:false};
            return false;
        };"""
        observers="""window.__trustedActions=[];window.__jsFaults=[];
          document.addEventListener('click',e=>{const a=e.target.closest('[data-action]');if(a)window.__trustedActions.push([a.dataset.action,e.isTrusted]);},true);
          window.addEventListener('error',e=>window.__jsFaults.push(String(e.message||e)));
          window.addEventListener('unhandledrejection',e=>window.__jsFaults.push(String(e.reason)));
        """
        script="window.__boardRequests=[];window.__storeRequests=[];window.__storeOwned="+json.dumps(self.store_owned)+";window.__hostSaves="+json.dumps(self.seed)+";"+transport+bootstrap+observers
        manager=view_manager(self.raw);remove_scripts(manager)
        injected=make_script(script.encode(),1,0,None,None);add_script(manager,injected);drop_script(injected)
        self.js("(window.__previousQAPage=true,true)")
        uri_load(self.raw,b'scarlet://localhost/index.html')
        self.wait("!window.__previousQAPage&&document.readyState==='complete'&&document.querySelector('#app')?.dataset.screen==='home'&&!!window.SkiesNative",30)
    def js(self,expr):
        values=[]
        @CB
        def returned(src,res,_):
            error=P();value=end_js(src,res,C.byref(error))
            if not value: values.append(('error',True));return
            p=to_string(value);s=C.string_at(p).decode();free(p);unref(value);values.append(('value',s))
        query=('JSON.stringify('+expr+')').encode()
        eval_js(self.raw,query,len(query),None,None,None,returned,None)
        until=time.monotonic()+15
        while not values and time.monotonic()<until:pump(.007)
        if not values or values[0][0]!='value':raise RuntimeError('WebKit JavaScript failed: '+expr[:150])
        return json.loads(values[0][1]) if values[0][1]!='undefined' else None
    def wait(self,expr,timeout=8):
        end=time.monotonic()+timeout
        while time.monotonic()<end:
            try:
                if self.js(expr):return
            except (RuntimeError,ValueError):pass
            pump(.05)
        raise RuntimeError('Timed out: '+expr+' '+str(self.state()))
    def state(self):
        return self.js("""(()=>{const f=window.SkiesFlight?.active;
          return {screen:document.querySelector('#app')?.dataset.screen,lang:document.documentElement.lang,
          osReduce:matchMedia('(prefers-reduced-motion: reduce)').matches,visibility:document.visibilityState,
          size:[innerWidth,innerHeight],gameTime:f?.getSnapshot()?.t,mode:f?.getSnapshot()?.mode,
          prefs:f?.prefs,renderFrames:f?.debug?.frames,failedAssets:f?.debug?.assetsFailed,
          actions:[...document.querySelectorAll('[data-action]')].filter(a=>a.getClientRects().length).map(a=>a.dataset.action)}})()""")
    def click(self,action):
        selector=json.dumps('[data-action="'+action+'"]')
        self.wait("Array.from(document.querySelectorAll("+selector+")).some(a=>a.getClientRects().length)")
        bounds="""(()=>{const element=[...document.querySelectorAll(SELECTOR)].find(e=>e.getClientRects().length);
          const r=element.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
          return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-action]')===element,disabled:!!element.disabled,viewport:innerHeight};})()""".replace('SELECTOR',selector)
        origin=self.window.get_window().get_origin()
        # Let the calling page's layout reach the actual displayed window.
        self.js("(()=>{window.__qaControlPainted=false;requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__qaControlPainted=true}));return true})()")
        self.wait("window.__qaControlPainted===true")
        for n in range(28):
            point=self.js(bounds)
            if point['hit'] and not point['disabled']:break
            if not point['hit'] and (point['y'] < 0 or point['y'] >= point['viewport']):
                down=point['y']>point['viewport']/2;direction=5 if down else 4
                move_x(self.x,0,self.scale*(origin[1]+190),self.scale*(origin[2]+int(point['viewport']*(.75 if down else .25))),0)
                button_x(self.x,direction,1,0);button_x(self.x,direction,0,20);sync_x(self.x,0)
            pump(.08)
        else: raise AssertionError('Control failing hit test: '+action+' '+str(point))
        x,y=round(self.scale*(point['x']+origin[1])),round(self.scale*(point['y']+origin[2]))
        previous=self.js("window.__trustedActions.length")
        move_x(self.x,0,x,y,0);sync_x(self.x,0);pump(.06)
        button_x(self.x,1,1,0);button_x(self.x,1,0,45);sync_x(self.x,0);pump(.18)
        # Delivery of an XTest event can trail its submission while the game
        # decodes a new scene. Wait for the same physical tap before reporting it.
        deadline=time.monotonic()+1.2
        observed=[]
        while time.monotonic()<deadline:
            observed=self.js("window.__trustedActions.slice("+str(previous)+")")
            if [action,True] in observed:break
            pump(.035)
        if [action,True] not in observed:
            raise AssertionError('Physical input missed '+action+', bounds '+str(point)+', origin '+str(origin)+', observed '+str(observed)+', state '+str(self.state()))

    def start(self):
        self.click('continue')
        self.wait("['intro','brief','flight'].includes(document.querySelector('#app').dataset.screen)")
        if self.state()['screen']=='intro':
            for i in range(1,4):
                self.wait("document.querySelector('.prologue10')?.dataset.beat==="+repr(str(i)))
                self.click('advance')
                self.wait("document.querySelector('.prologue10')?.dataset.beat!=="+repr(str(i)))
        if self.state()['screen']=='brief':self.click('start-stage')
        self.wait("window.SkiesFlight?.active?.root?.dataset.ready==='true'&&window.SkiesFlight.active.getSnapshot().t>.25")
    def grab(self):
        win=self.window.get_window();width,height=self.window.get_size();origin=win.get_origin()
        # Read the screen, including GTK and WebKit compositing, rather than either game canvas.
        pb=Gdk.pixbuf_get_from_window(Gdk.get_default_root_window(),origin[1],origin[2],width,height)
        if not pb:raise RuntimeError('Screen read failed')
        if (width*self.scale,height*self.scale)!=(pb.get_width(),pb.get_height()) or width>Gdk.Screen.get_default().get_width() or height>Gdk.Screen.get_default().get_height():raise RuntimeError('Window extends beyond the display; select a larger framebuffer')
        return np.array(Image.frombytes('RGB' if pb.get_n_channels()==3 else 'RGBA',(pb.get_width(),pb.get_height()),pb.get_pixels(),'raw','RGB' if pb.get_n_channels()==3 else 'RGBA',pb.get_rowstride()).convert('RGB'))
    def reenter(self):
        self.seed=self.js('window.__hostSaves')
        self.load();self.start()

