import { analyzer, compare } from './pitch.js';

function draw(canvas, reference, {line = [], differences = []}) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const scale = devicePixelRatio || 1;
  canvas.width = w*scale;
  canvas.height = h*scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale,scale);
  const x = (i,length = reference.length) => 38+(w-49)*i/(length-1);
  const mid = (h-30)/2;
  const limit = Math.max(7,...reference.map(Math.abs),...line.map(Math.abs));
  const y = pitch => mid - (mid-12)*pitch/limit;
  ctx.font = '12px system-ui';
  ctx.fillStyle = '#625b50';
  ctx.fillText('High',4,18);
  ctx.fillText('Low',4,h-40);
  ctx.strokeStyle = '#d9cdb8';
  for (const level of [-1,-.5,0,.5,1]) {
    ctx.beginPath();
    ctx.moveTo(38,y(level*limit));
    ctx.lineTo(w-11,y(level*limit));
    ctx.stroke();
  }
  ctx.fillStyle = '#963e3228';
  for (const [a,b] of differences) ctx.fillRect(x(a),10,x(b)-x(a),h-50);
  ctx.fillStyle = '#24231f';
  ctx.textAlign = 'center';
  ctx.font = (w < 290 ? 12 : 14)+'px system-ui';
  // JVNV alignment ends 昨日 at 0.45s, pauses until 0.92s and starts
  // 見ました around 1.37s. Positions are relative to the voiced span.
  for (const [word,position] of [['きのう',.09],['えいがを',.59],['みました',.86]]) {
    ctx.fillText(word,38+(w-49)*position,h-10);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [points,color,weight] of [[reference,'#215fbc',4],[line,'#08774f',2.6]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.beginPath();
    points.forEach((p,i) => {
      if (p == null) return;
      const px = x(i,Math.max(reference.length,points.length));
      if (points[i-1] == null) ctx.moveTo(px,y(p));
      ctx.lineTo(px,y(p));
    });
    ctx.stroke();
  }
}

export function openPronunciation(root) {
  const [listen,record,replay] = root.querySelectorAll('button');
  const status = root.querySelector('[role=status]');
  const canvas = root.querySelector('canvas');
  const context = new AudioContext();
  let reference, sample, take, player, stream, input, capture, timer;
  let result = {}, closed = false, pending = false, worklet;
  root.hidden = false;
  status.textContent = 'Loading reference…';
  const render = () => { if (reference) draw(canvas, reference, result); };
  const observer = new ResizeObserver(render);
  observer.observe(canvas);
  function controls() {
    record.disabled = pending || !reference;
    record.textContent = capture ? 'Stop' : 'Record';
    record.classList.toggle('active', !!capture);
    listen.disabled = pending || !!capture || !reference;
    replay.disabled = listen.disabled || !take;
  }
  controls();
  fetch(new URL('./movie.wav',import.meta.url))
    .then(response => response.arrayBuffer())
    .then(bytes => context.decodeAudioData(bytes))
    .then(buffer => {
      if (closed) return;
      sample = buffer;
      reference = analyzer(buffer.sampleRate)(buffer.getChannelData(0));
      render();
      controls();
      status.textContent = 'Listen, then record the sentence.';
    }).catch(() => {
      if (!closed) status.textContent = 'Reference unavailable. Reopen practice to retry.';
    });

  async function play(buffer) {
    try {
      player?.stop();
      await context.resume();
      if (closed || pending || capture) return;
      player = context.createBufferSource();
      player.buffer = buffer;
      player.connect(context.destination);
      player.start();
    } catch {
      if (!closed) status.textContent = 'Playback interrupted. Tap to retry.';
    }
  }
  listen.onclick = () => play(sample);
  replay.onclick = () => play(take);

  function release() {
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    input?.disconnect();
    if (capture) {
      capture.port.onmessage = null;
      capture.disconnect();
    }
    stream = input = capture = null;
  }

  async function start() {
    player?.stop();
    pending = true;
    controls();
    status.textContent = 'Waiting for microphone…';
    try {
      await context.resume();
      if (closed) return;
      worklet ??= context.audioWorklet.addModule(new URL('./capture.js',import.meta.url));
      await worklet;
      if (closed) return;
      stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount:1}});
      if (closed || document.hidden) {
        release();
        if (!closed) status.textContent = 'Tap Record to try again.';
        return;
      }
      input = context.createMediaStreamSource(stream);
      capture = new AudioWorkletNode(context,'practice-capture');
      const rate = context.sampleRate;
      const samples = new Float32Array(rate*8);
      const analyze = analyzer(rate);
      let count = 0, last = 0;
      take = null;
      result = {};
      render();
      status.textContent = 'Recording… Tap Stop when finished.';
      function finish() {
        release();
        record.onclick = start;
        if (count) {
          take = context.createBuffer(1,count,rate);
          take.copyToChannel(samples.subarray(0,count),0);
        }
        result = compare(reference, analyze(samples.subarray(0,count)));
        status.textContent = result.score == null
          ? 'Too little matching speech. Try again in a quiet place at a similar pace.'
          : 'Pitch similarity · ' + result.score + '%';
        render();
        controls();
      }
      capture.port.onmessage = ({data}) => {
        if (count + data.length > samples.length) return finish();
        samples.set(data,count);
        count += data.length;
        if (count-last < rate*.06) return;
        last = count;
        result = {line: analyze(samples.subarray(0,count))};
        render();
      };
      input.connect(capture);
      capture.connect(context.destination); // Worklet output is silent.
      record.onclick = finish;
      timer = setTimeout(finish,8000);
    } catch {
      release();
      worklet = null;
      if (!closed) status.textContent = 'Check microphone permissions and use a recent browser over HTTPS. Then try again.';
    } finally {
      pending = false;
      if (!closed) controls();
    }
  }
  record.onclick = start;
  function interrupt() {
    if (!document.hidden) return;
    player?.stop();
    if (capture) record.click();
  }
  document.addEventListener('visibilitychange',interrupt);
  function close() {
    if (closed) return;
    closed = true;
    release();
    player?.stop();
    context.close();
    observer.disconnect();
    document.removeEventListener('visibilitychange',interrupt);
    listen.onclick = record.onclick = replay.onclick = null;
    take = player = null;
    canvas.width = 0;
    root.hidden = true;
  }
  return close;
}
