import { reading } from './sentence.js';

// Each mora gets one column. Interpolate the marker and both contours using
// the same synthesis boundaries, reserving a narrow gap for the comma.
export function position(voice, seconds) {
  const { starts, end, pause } = voice;
  const i = starts.findLastIndex(t => t <= seconds);
  if (i < 0) return 0;
  const stop = i === 2 && pause ? pause : starts[i+1] ?? end;
  if (seconds > stop && i === 2) return 2.85 + .3*(seconds-stop)/(starts[3]-stop);
  const fraction = Math.min(1,(seconds-starts[i])/(stop-starts[i]));
  if (pause && i === 2) return i + fraction*.85;
  if (pause && i === 3) return i + .15 + fraction*.85;
  return i+fraction;
}

function surface(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w*ratio) || canvas.height !== Math.round(h*ratio)) {
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
  }
  const c = canvas.getContext('2d');
  c.setTransform(ratio,0,0,ratio,0,0);
  c.clearRect(0,0,w,h);
  const unit = w*.88/11;
  return {c,w,h,unit};
}

// A categorical diagram, independent of the speaker and the acoustic data.
export function drawStandard(canvas) {
  const {c,w,unit} = surface(canvas);
  c.textAlign = 'center';
  c.font = '12px system-ui';
  c.fillStyle = '#625b50';
  c.fillText('H',w*.05,19);
  c.fillText('L',w*.05,42);
  let start = 0;
  for (const [levels,label] of [['LHH','平板 [0]'],['LHHH','平板 [0]'],['LHLL','中高 [2]']]) {
    const centers = [...levels].map((level,i) => [w*.1+(start+i+.5)*unit,level==='H'?15:38]);
    c.strokeStyle = c.fillStyle = '#233b58';
    c.lineWidth = 2;
    c.beginPath();
    for (const [x,y] of centers) c.lineTo(x,y);
    c.stroke();
    centers.forEach(([x,y],i)=>{
      c.beginPath();
      c.arc(x,y,4,0,Math.PI*2);
      c.fill();
      c.font = '600 '+Math.min(19,unit*.78)+'px system-ui';
      c.fillText(reading[start+i],x,65);
    });
    c.font = '13px system-ui';
    c.fillText(label,w*.1+(start+levels.length/2)*unit,87);
    start += levels.length;
  }
}

export function draw(canvas, voice, reference, result, marker) {
  const {c,w,h,unit} = surface(canvas);
  const x = time => w*.1+unit*position(voice,time);
  const {line=[],differences=[]} = result;
  const top = 20, bottom = h-43;
  const high = 7, low = -7;
  const y = p => top+(bottom-top)*(high-Math.min(high,Math.max(low,p)))/(high-low);
  c.fillStyle = '#ed8b2638';
  for (const [a,b] of differences) c.fillRect(x(a),10,x(b)-x(a),bottom);
  c.font = '12px system-ui';
  c.textAlign = 'left';
  c.fillStyle = '#645f54';
  c.fillText('+7',5,top+4);
  c.fillText('0',9,(top+bottom)/2+4);
  c.fillText('−7',5,bottom+4);
  c.strokeStyle = '#d9d2c4';
  c.setLineDash([5,5]);
  c.lineWidth = 1;
  for (const level of [top,(top+bottom)/2,bottom]) {
    c.beginPath(); c.moveTo(w*.1,level); c.lineTo(w*.98,level); c.stroke();
  }
  c.textAlign = 'center';
  c.font = '600 '+Math.min(25,unit*.79)+'px system-ui';
  c.fillStyle = '#24231f';
  [...reading].forEach((kana,i) => c.fillText(kana,w*.1+unit*(i+.5),h-9));
  c.lineCap = c.lineJoin = 'round';
  function curve(points, color, weight, dash, time) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.setLineDash(dash);
    c.beginPath();
    let last;
    points.forEach((p,i) => {
      if (p == null) { last = null; return; }
      const seconds = time(i);
      if (seconds > voice.end) return;
      const px = x(seconds), py = y(p);
      if (!last) c.moveTo(px,py);
      else c.quadraticCurveTo(last.x,last.y,(px+last.x)/2,(py+last.y)/2);
      if (points[i+1] == null) c.lineTo(px,py);
      last = {x:px,y:py};
    });
    c.stroke();
  }
  curve(reference,'#287cca',5,[],i=>.0225+i*.015);
  curve(line,'#b35c08',3.8,[6,6],result.time);
  if (marker != null) {
    const px = x(marker);
    c.setLineDash([]);
    c.fillStyle = '#292723';
    c.fillRect(px-1,10,2,bottom+2);
    c.beginPath(); c.moveTo(px-7,4); c.lineTo(px+7,4); c.lineTo(px,14); c.fill();
  }
}
