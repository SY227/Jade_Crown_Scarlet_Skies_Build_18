/* Registered, stage-streamed animation sheets. Poses use simulation time and share the combat anchor. */
(function (global) {
  'use strict';
  const cell = 144;
  const artFraction = .78;
  const families = {
    hop: 'E01 E08 E21 L01 L05 L37 L40 L43',
    scamper: 'E02 L02',
    stride: 'E03 E11 E15 L03 L07 L11 L12 L25 L44 L48',
    crouch: 'E04 E09 E20 E22 L08 L10 L14 L21',
    drift: 'E05 E16 E18 L20 L24',
    bound: 'E06 E10 E13 L09 L27 L29 L39',
    swing: 'E07 E12 E23 L04 L13 L16 L26 L30',
    wing: 'E14 E24 L19 L22 L23 L35 L38 L41 L47',
    ribbon: 'E17 L28 L42',
    roll: 'E19 L32 L36',
    heavy: 'L06 L17 L31 L33 L34 L45',
    slash: 'L15 L18 L46',
  };
  const tallPaintings = {E03: 1.0323, E06: 1.0048, E07: 1.0401, E10: 1.0197, E12: 1.0427, E16: 1.1067, E18: 1.0024, E19: 1.0048, E23: 1.0172};
  const cyclesPerSecond = {hop:1.2, stride:1.32, scamper:1.65, heavy:.96, bound:1.32,
    wing:1.18, swing:.86, crouch:1.04, ribbon:.80, roll:1.45, slash:1.15, drift:.88};
  const registeredSquare = new Set(['L01','E01','E07','E14','E17']);
  const sprites = new Map();
  for (const [family, ids] of Object.entries(families)) {
    for (const id of ids.split(' ')) {
      sprites.set(id, {
        url:'assets/spirit-motion/'+id+'.webp', family,
        // Redrawn actors use square, pre-registered key art.
        scale:(registeredSquare.has(id)?1:(tallPaintings[id]||1)) / artFraction
      });
    }
  }

  function source(id) { return sprites.get(id)?.url; }

  function frameIndex(actor, time, reduced, recoil, costume=actor.kind) {
    let warning=0, firedAt=-Infinity;
    for (const slot of actor.slots || []) {
      if (!slot.active) continue;
      warning=Math.max(warning,slot.warning||0);
      firedAt=Math.max(firedAt,slot.firedAt??-Infinity);
    }
    // The strongest warning pose reads even when the marked emitter is being hit.
    if (warning>0) return warning<.19?8:warning<.43?9:warning<.73?10:11;
    const since=time-firedAt;
    if (since>=0 && since<.30) return since<.09?12:since<.19?13:14;
    if (!reduced && recoil>.38) return 15;
    const turn=actor.maneuver;
    if(turn && time<turn.commit && turn.commit-time<.32){
      // Hold a compact contact pose for the last beat of an announced body move.
      return actor.role==='spring'?3:actor.role==='sweep'?6:2;
    }
    const profile=sprites.get(costume);
    const age=Math.max(0,time-(actor.born||0));
    // Personal phase keeps a single formation from moving as a row of identical puppets.
    const offset=(actor.i||0)*.283+(actor.event?.centerLane||0)*.137;
    const cadence=cyclesPerSecond[profile?.family]||1.2;
    return Math.floor((age*cadence*(reduced ? .78 : 1)+offset)*8)%8;
  }

  // Eye landmarks on the registered 96-unit idle tile. A one-eyed object keeps
  // a single ember. Winged and side-facing spirits retain their asymmetry.
  const eyeRows={
    E:['49,31','57,40','48,44','44,32','49,38','54,35','53,43','52,32','57,40','41,52','45,48','52,44','49,51','52,45','49,39','50,46','56,45','47,44','51,49','43,48','49,45','45,45','49,49','39,48'],
    L:['48,37','48,44','45,41','48,35','41,47','49,45','49,45','44,46','46,48','48,49','49,44','43,44','52,49','50,50','53,45','50,47','44,48','49,47','48,45','48,46','48,44','53,49','46,54','48,46','48,45','49,47','49,46','48,47','46,45','47,47','53,47','48,45','60,38','51,48','51,49','50,49','48,44','49,47','42,47','47,45','47,45','50,45','46,45','48,46','46,43','47,44','51,44','49,46']
  };
  for(const [id,profile] of sprites){
    profile.eye=eyeRows[id[0]][Number(id.slice(1))-1].split(',').map(Number);
  }
  // Newly painted leads are registered on their own faces.
  sprites.get('L41').eye=[56*2/3,62*2/3];
  sprites.get('L43').eye=[48,47*2/3];
  sprites.get('L47').eye=[74*2/3,28];
  const singleEye=new Set(['E07','E17','E21','E23','L04','L13','L16','L26','L28','L32','L36','L37','L40','L41','L43']);
  const plates=new WeakMap();
  const tile=96,pad=7,side=tile+2*pad;
  function smallCanvas(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=side;return canvas;
  }
  // Map the painted values into blue-black lacquer and tarnished gold. Reserving
  // the lightest silver and brass keeps each face and prop legible at 40 px.
  const inkRamp=Array.from({length:256},(_,value)=>{
    const high=Math.max(0,value-121)/134,low=Math.min(value,121)/121;
    return [11+32*low+113*high,15+25*low+103*high,24+24*low+86*high];
  });
  function inkPalette(ctx){
    try{
      const pixels=ctx.getImageData(0,0,side,side),data=pixels.data;
      for(let i=0;i<data.length;i+=4){
        if(!data[i+3])continue;
        const r=data[i],g=data[i+1],b=data[i+2],v=(r*3+g*6+b)/10|0;
        const ink=inkRamp[v];
        if(r>g*1.06 && g>b*1.36 && g>109){
          const gold=Math.min(1,Math.max(0,(v-79)/149));
          data[i]=67+152*gold;data[i+1]=50+127*gold;data[i+2]=42+63*gold;
        }else{data[i]=ink[0];data[i+1]=ink[1];data[i+2]=ink[2];}
      }
      ctx.putImageData(pixels,0,0);
    }catch(error){
      // A host may protect pixel reads from local scheme images.
      if(error.name!=='SecurityError')throw error;
      ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(14,17,30,.50)';ctx.fillRect(0,0,side,side);
    }
  }
  function rimmed(atlas,frame,size,corrupt,costume){
    let variants=plates.get(atlas);
    if(!variants){variants=new Map();plates.set(atlas,variants);}
    const rim=Math.round(2*tile/size*2)/2,key=(corrupt?100:0)+rim;
    let frames=variants.get(key);
    if(!frames){frames=[];variants.set(key,frames);}
    if(frames[frame])return frames[frame];
    const art=smallCanvas(),brush=art.getContext('2d');
    brush.drawImage(atlas,(frame%4)*cell,Math.floor(frame/4)*cell,cell,cell,pad,pad,tile,tile);
    const out=smallCanvas(),c=out.getContext('2d');
    for(let i=0;i<8;i++){
      const theta=i*Math.PI/4;c.drawImage(art,rim*Math.cos(theta),rim*Math.sin(theta));
    }
    c.globalCompositeOperation='source-in';c.fillStyle='#fff2d6';c.fillRect(0,0,side,side);
    c.globalCompositeOperation='source-over';
    if(corrupt){
      inkPalette(brush);
      brush.globalCompositeOperation='source-atop';brush.translate(pad,pad);
      brush.strokeStyle='#d5aa65';brush.lineWidth=1.25;brush.lineJoin='bevel';
      brush.beginPath();brush.moveTo(17,21);brush.lineTo(35,36);brush.lineTo(30,39);brush.lineTo(39,48);
      brush.moveTo(33,37);brush.lineTo(28,40);brush.lineTo(25,46);
      brush.moveTo(75,52);brush.lineTo(58,61);brush.lineTo(61,66);brush.lineTo(47,78);brush.stroke();
      const eye=sprites.get(costume).eye;
      const y=eye[1]+(frame===12?-2:frame===11?1:0);
      const stampEye=(x,y)=>{
        brush.fillStyle='#9e2230';brush.beginPath();brush.ellipse(x,y,3.7,2.5,-.14,0,Math.PI*2);brush.fill();
        brush.fillStyle='#ff5e50';brush.beginPath();brush.ellipse(x,y,2.4,1.25,-.14,0,Math.PI*2);brush.fill();
        brush.fillStyle='#ffd9ac';brush.fillRect(x-.65,y-.75,1.25,1.25);
      };
      if(singleEye.has(costume))stampEye(eye[0],y);
      else{const spacing=costume==='L47'?16/3:4.3;stampEye(eye[0]-spacing,y);stampEye(eye[0]+spacing,y-.8);}
    }
    c.drawImage(art,0,0);frames[frame]=out;return out;
  }

  const windupLean=[.28,.54,.78,1];
  function draw(context, atlas, actor, time, reduced, recoil, costume=actor.kind, corrupt=false) {
    const profile=sprites.get(costume);
    if (!atlas || !profile) return false;
    const frame=frameIndex(actor,time,reduced,recoil,costume);
    const size=(actor.width||47)*profile.scale;
    const turn=actor.maneuver;
    let bank=actor.rotation||0;
    if(turn && time<turn.commit){
      const windup=Math.min(1,(time-turn.began)/.32);
      bank=-Math.sign(turn.targetX-turn.pivotX)*.17*windup;
    }
    const warn=frame>=8&&frame<=11?windupLean[frame-8]:0;
    const slot=warn&&actor.slots?.find(s=>s.active&&s.warning);
    const aim=Math.sign(Math.sin(slot?.angle||0)) || (actor.x<195?1:-1);
    const angle=(reduced?0:Math.max(-.32,Math.min(.32,bank))*(turn ? .68 : .55))
      +aim*warn*(reduced?.075:.265);
    const x=actor.x,y=actor.y-(reduced?0:Math.min(1.35,recoil||0));
    const plate=rimmed(atlas,frame,size,corrupt,costume),w=size*side/tile;
    if (angle) {
      context.save();context.translate(x,y);context.rotate(angle);
      context.drawImage(plate,-w/2,-w/2,w,w);context.restore();
    } else context.drawImage(plate,x-w/2,y-w/2,w,w);
    return true;
  }
  global.SkiesSpiritMotion=Object.freeze({source,draw,frameIndex});
})(window);
