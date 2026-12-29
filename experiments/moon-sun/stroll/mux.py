"""Put browser-encoded VP9 frames into a seekable WebM without transcoding."""
import json
import sys
import struct
from fractions import Fraction

import av

path, rate, frames = sys.argv[1:]
fps, total = int(rate), int(frames)
source = sys.stdin.buffer
with av.open(path, 'w', format='webm') as webm:
    stream = webm.add_stream('vp9', rate=fps)
    stream.width, stream.height = 1056, 720
    stream.pix_fmt = 'yuv420p'
    for i in range(total):
        size, = struct.unpack('>I', source.read(4))
        packet = av.Packet(source.read(size))
        packet.stream = stream
        packet.time_base = Fraction(1, fps)
        packet.pts = packet.dts = i
        packet.duration = 1
        packet.is_keyframe = i % fps == 0
        webm.mux(packet)
    assert not source.read(1)
with av.open(path) as movie:
    assert len(movie.streams.audio) == 0
    stamps = []
    for frame in movie.decode(video=0):
        assert (frame.width, frame.height) == (1056, 720)
        assert abs(frame.time-len(stamps)/fps) < .001
        stamps.append(frame.time)
    assert len(stamps) == total
    print(json.dumps(dict(count=len(stamps), last=stamps[-1], duration=movie.duration/av.time_base)))
