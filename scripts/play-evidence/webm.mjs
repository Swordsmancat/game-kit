// Single-blob Chromium MediaRecorder output (VP8, optional Opus). The capture rate
// varies even when 30 fps is requested. Step by the actual presentation times.
export function indexWebm(bytes) {
  function vint(offset, keepMarker) {
    const first = bytes[offset];
    if (!first) throw new Error('WebM 元素缺失或损坏');
    const size = Math.clz32(first) - 23;
    if (offset + size > bytes.length) throw new Error('WebM 文件截断');
    let value = keepMarker ? first : first & (255 >> size);
    for (let i = 1; i < size; i++) value = value * 256 + bytes[offset + i];
    return [value, offset + size];
  }
  function* children(start, end) {
    while (start < end) {
      const [id, len] = vint(start, true);
      const [size, pos] = vint(len, false);
      start = pos + size;
      if (start > end) throw new Error('WebM 文件截断或长度未知');
      yield [id, pos, start];
    }
  }
  const number = (pos, end) => bytes.readUIntBE(pos, end - pos);
  const segment = [...children(0, bytes.length)].find(([id]) => id === 0x18538067);
  if (!segment) throw new Error('缺失 WebM Segment');
  let scaleMs = 1, video, audio, audioPackets = 0;
  const frames = [];
  for (const [id, pos, end] of children(segment[1], segment[2])) {
    if (id === 0x1549a966) {
      for (const [field, a, b] of children(pos, end)) {
        if (field === 0x2ad7b1) scaleMs = number(a, b) / 1e6;
      }
    } else if (id === 0x1654ae6b) {
      for (const [entry, a, b] of children(pos, end)) {
        if (entry !== 0xae) continue;
        let track, type;
        for (const [field, x, y] of children(a, b)) {
          if (field === 0xd7) track = number(x, y);
          if (field === 0x83) type = number(x, y);
        }
        if (type === 1) video = track;
        if (type === 2) audio = track;
      }
    } else if (id === 0x1f43b675) {
      let base;
      for (const [field, a, b] of children(pos, end)) {
        if (field === 0xe7) base = number(a, b);
        if (field !== 0xa3) continue;
        const [track, time] = vint(a, false);
        if (time + 3 >= b || base === undefined) throw new Error('WebM 块缺少时间或数据');
        if (track === audio) audioPackets++;
        if (track === video) {
          const ms = (base + bytes.readInt16BE(time)) * scaleMs;
          if (bytes[time + 2] & 6 || ms <= frames.at(-1)) throw new Error('不支持此 WebM 帧布局');
          frames.push(ms);
        }
      }
    }
  }
  if (!frames.length) throw new Error('没有可索引的视频帧');
  return { frames, audioPackets };
}
