#!/usr/bin/env python3
"""Render Build 19's three original cues. Requires Python with numpy/scipy and FFmpeg.

Usage: python3 Tools/compose_score19.py Web/assets
The other 23 campaign masters are authored recordings and are not regenerated here.
"""
import argparse
import json
import math
import re
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

RATE = 32000
TAU = 2 * np.pi


@lru_cache(maxsize=400)
def note(kind, midi, seconds, variation):
    rng = np.random.default_rng(11903 + int(midi) * 97 + variation)
    t = np.arange(max(1, round(seconds * RATE))) / RATE
    hz = 440 * 2 ** ((midi-69)/12)
    phase = TAU * hz * t
    def envelope(attack, release):
        return np.minimum(1, t/attack) * np.minimum(1, (seconds-t)/release)
    if kind in ('silk','clav'):
        # Two plucked courses. Higher partials damp faster, with a small bridge transient.
        length = .47 if kind == 'clav' else .86
        s = np.zeros_like(t)
        for k, strength in enumerate((1,.60,.31,.27,.20,.11,.085), 1):
            ratio = k * math.sqrt(1+.00013*k*k)
            s += strength * np.exp(-t*(1+k*.36)/length) * (
                .62*np.sin(phase*ratio) + .38*np.sin(phase*ratio*1.002))
        s += .06*rng.normal(size=t.size)*np.exp(-90*t)
        s *= envelope(.0028,.055)
    elif kind=='pipe':
        # Air and a late fingertip vibrato around an asymmetric bamboo flute spectrum.
        vib = .15 * np.minimum(1, 2.5*t) * np.sin(2*np.pi*(5.0+.12*variation)*t)
        ph = phase + vib + .26*np.exp(-t*19)
        breath = sosfilt(butter(2,[1600,5500],fs=RATE,btype='bandpass',output='sos'),rng.normal(size=t.size))
        s=(np.sin(ph)+.23*np.sin(2*ph)+.32*np.sin(3*ph)+.08*np.sin(4*ph)+.08*breath) * envelope(.055,.10)
        s*= .79 + .23*np.exp(-2.7*t)
    elif kind in ('choir','horn','bass'):
        # Chorused sustained strings, a rounded horn, and a short struck low-string patch.
        s=np.zeros_like(t)
        harmonics={'choir':[.8,.38,.27,.19,.10,.065,.045,.028],
                   'horn':[1,.52,.31,.23,.14,.09,.065,.032],
                   'bass':[1,.50,.40,.31,.15,.12,.06]}[kind]
        for k, strength in enumerate(harmonics,1):
            s += strength*(.56*np.sin(k*phase)+.44*np.sin(k*phase*1.0025+.31*k))
        if kind=='bass':
            s*=np.exp(-1.8*t)*envelope(.009,.07)
        else:
            s*=envelope(.13 if kind=='choir' else .055,.115)
            s*=.74+.25*np.sin(np.pi*np.minimum(1,t/seconds))
    elif kind=='bell':
        s=sum(a*np.sin(phase*k)*np.exp(-t*r) for k,a,r in [(1,1,1.8),(2.36,.40,2.6),(3.12,.22,4.0),(5.18,.09,5.8)])
        s*=envelope(.004,.10)
    elif kind in ('drum','rim','metal'):
        base={'drum':61,'rim':173,'metal':235}[kind]
        bend={'drum':58,'rim':31,'metal':9}[kind]
        p=TAU*(base*t+bend*.038*(1-np.exp(-t/.038)))
        noise=rng.normal(size=t.size)
        if kind=='drum':
            s=.91*np.sin(p)*np.exp(-6*t)+.37*np.sin(p*1.55)*np.exp(-8*t)+.18*noise*np.exp(-85*t)
        elif kind=='rim':
            s=.56*np.sin(p)*np.exp(-26*t)+.51*np.sin(2.52*p)*np.exp(-30*t)+.33*noise*np.exp(-55*t)
        else:
            air=sosfilt(butter(2,3200,fs=RATE,btype='highpass',output='sos'),noise)
            s=.27*air*np.exp(-9*t)+sum(.15*np.sin(p*k)*np.exp(-4*t) for k in [2.1,3.7,5.8,6.95])
        s*=envelope(.0017,.045)
    else:
        raise ValueError(kind)
    return s.astype(np.float32)


class Ensemble:
    def __init__(self, bpm, bars):
        self.beat=60/bpm
        self.frames=round(4*bars*self.beat*RATE)
        self.mix=np.zeros((self.frames+3*RATE,2),np.float32)

    def play(self, beat, kind, pitch, duration, level, pan=0, variation=0):
        start=round(beat*self.beat*RATE)
        timbre=note(kind,pitch,round(duration*self.beat,5),variation)
        count=min(len(timbre),len(self.mix)-start)
        angle=(pan+1)*np.pi/4
        self.mix[start:start+count,0] += level*math.cos(angle)*timbre[:count]
        self.mix[start:start+count,1] += level*math.sin(angle)*timbre[:count]

    def finish(self,loop=True):
        dry=self.mix[:self.frames].copy()
        if loop: dry[:3*RATE]+=self.mix[self.frames:]
        out=dry.copy()
        for sec,gain in [(0.047,.09),(.083,.07),(.131,.065),(.197,.04),(.293,.026)]:
            shift=round(sec*RATE)
            out[shift:] += gain*dry[:-shift,::-1]
            if loop: out[:shift] += gain*dry[-shift:,::-1]
        if not loop: out[-round(.16*RATE):]*=np.linspace(1,0,round(.16*RATE))[:,None]
        return out


def harbor():
    # Lanterns at the ferry. Sixteen bars, with a flute answer in bars 5-8.
    band=Ensemble(75,16)
    roots=[50,46,53,48,50,53,46,48,55,46,53,48,50,46,48,50]
    melody=[[(.5,69,1),(2,72,1.35)],[(0,74,1.4),(2.1,72,.7),(3.15,69,.64)],
            [(.15,65,1.5),(2.35,67,1.1)],[(.22,69,.83),(1.5,67,.8),(2.73,62,1.05)]]
    for bar,root in enumerate(roots):
        a=bar*4
        for j,p in enumerate([root,root+7,root+12,root+7]):
            band.play(a+[0,.78,2.03,3.40][j],'silk',p,1.7,.17 if j%2==0 else .105,-.39,bar%3)
        band.play(a+.012,'bass',root-12,2.9,.105,.06)
        band.play(a+.08,'choir',root+7,3.6,.037,.35)
        if 4<=bar<12:
            for offset,p,length in melody[bar%4]:
                band.play(a+offset,'pipe',p+(0 if bar<8 else -5),length,.142,.23,bar%3)
        else:
            for offset,p,length in melody[bar%4]:
                band.play(a+offset,'silk',p+(0 if bar<4 else 2),length+1,.135,.27,bar%3)
        if bar%4 in (1,3): band.play(a+3.45,'bell',81 if bar%4==1 else 74,2.4,.038,.51)
    return band.finish()


def guardian():
    # Return to the First Ferry. Fanfare, chase, half-time bridge, counterpoint and recapitulation.
    band=Ensemble(128,48)
    roots=[[38,38,41,36,34,36,41,33],[38,41,43,36,34,41,36,33],
           [43,43,41,36,34,38,36,33],[38,41,34,36,43,41,36,33],
           [46,41,43,36,34,41,36,33],[38,34,41,36,43,34,33,38]]
    themes=[
        [[(0,74,.68),(.77,74,.25),(1.5,77,.43),(2.04,79,.85),(3.05,77,.72)],
         [(0,72,1.15),(1.55,69,.42),(2.1,72,.7),(3.2,74,.66)]],
        [[(0,77,.5),(.61,81,.42),(1.32,79,.55),(2.05,77,.65),(3.05,74,.6)],
         [(.05,72,.53),(.78,74,.49),(1.53,77,.5),(2.28,79,1.17)]],
        [[(.06,69,1.6),(2.34,72,1.29)],[(.06,74,1.4),(1.96,72,.66),(3.05,67,.75)]],
        [[(0,74,.35),(.47,77,.32),(1.05,79,.7),(2.10,81,.66),(3.04,84,.66)],
         [(.02,81,.60),(.87,79,.36),(1.50,77,.48),(2.22,74,1.00)]],
        [[(0,77,1.0),(1.53,79,.25),(2.05,81,1.30)],
         [(.01,84,.6),(.84,81,.43),(1.52,79,.65),(2.55,77,.93)]],
        [[(0,74,.42),(.63,77,.36),(1.25,79,.52),(2.08,86,1.07)],
         [(.05,84,.64),(.92,81,.40),(1.61,79,.39),(2.15,77,.42),(3.04,74,.77)]]]
    for bar in range(48):
        a=bar*4; part=bar//8; root=roots[part][bar%8]; bridge=part==2
        intensity=[.76,.87,.56,.90,.81,1][part]
        lead='pipe' if part in (1,2,4) else 'horn'
        for off,p,dur in themes[part][bar%2]:
            band.play(a+off,lead,p-(12 if lead=='horn' else 0),dur,.21*intensity,.13,bar%3)
            if part in (3,5):
                band.play(a+off+.016,'pipe',p,dur*.94,.084,.39,(bar+1)%3)
        for j,p in enumerate([root+12,root+19,root+24,root+19,root+12,root+24,root+19,root+24]):
            if bridge and j%2: continue
            band.play(a+j*.5+.014*(j%2),'clav',p,.90,.118*intensity*(.82 if j%2 else 1),-.44,bar%4)
        for off in ([0,2.5] if bridge else [0,1.50,2,3.50]):
            band.play(a+off,'bass',root+(7 if off==3.5 else 0),.80,.25*intensity,-.04)
        band.play(a+.04,'choir',root+19,3.75,.064,.35)
        band.play(a+.06,'choir',root+24,3.6,.039,-.18)
        for j,off in enumerate([0,2] if bridge else [0,1.5,2,3.25]):
            band.play(a+off,'drum',0,1.45,(.33 if j%2==0 else .17)*intensity,-.06,j%3)
        if not bridge:
            for off in ([1,3,3.62] if bar%2==1 else [1,2.75,3]):
                band.play(a+off,'rim',0,.48,.105*intensity,.43,bar%3)
        if bar%4==0: band.play(a+.02,'metal',0,2.0,.13*intensity,-.4,bar%3)
        if bar%8==7:
            for j in range(4): band.play(a+3+j*.25,'drum',0,.64,.085+.022*j,.23,j)
    return band.finish()


def defeat():
    band=Ensemble(92,1)
    for offset,pitch in [(0,74),(.48,69),(1.05,62)]:
        band.play(offset,'bell',pitch,2.15,.16,.27)
        band.play(offset+.02,'silk',pitch-12,2.32,.28,-.33)
    band.play(1.10,'drum',0,1.5,.20,0)
    return band.finish(False)


def master(samples,path,target,folder):
    raw=folder/'raw.wav'
    wavfile.write(raw,RATE,samples.astype(np.float32))
    command=['ffmpeg','-hide_banner','-nostdin','-i',str(raw)]
    probe=subprocess.run(command+['-af',f'loudnorm=I={target}:TP=-1.5:LRA=12:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
    measure=json.loads(re.search(r'\{[^{}]*"input_i"[^{}]*\}',probe.stderr).group())
    gain=min(target-float(measure['input_i']),-1.5-float(measure['input_tp']))
    if path.suffix == '.m4a':
        # Give packet-rounded AAC decoders real loop audio beyond the musical endpoint.
        wavfile.write(raw,RATE,np.concatenate((samples,samples[:4096])).astype(np.float32))
    codec=['-c:a','aac','-profile:a','aac_low','-b:a','128k','-movflags','+faststart'] if path.suffix=='.m4a' else ['-c:a','pcm_s16le']
    subprocess.run(command+['-loglevel','error','-y','-af',f'volume={gain:.4f}dB']+codec+[str(path)],check=True)
    print(path.name,round(len(samples)/RATE,3),'seconds',round(gain,2),'dB gain')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('assets',type=Path)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as td:
        for compose,name,target in [(harbor,'score/M00_lanterns_at_the_ferry.m4a',-20),
                                    (guardian,'score/R08_guardian.m4a',-18),
                                    (defeat,'sound/cue_falling_seal.wav',-20)]:
            master(compose(),args.assets/name,target,Path(td))
