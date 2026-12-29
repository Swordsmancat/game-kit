import sys
import io
import struct
import av
from PIL import Image

# Browser PNGs are the color reference. 4:4:4 avoids tinting one-pixel lines.
name, fps, count = sys.argv[1:]
with av.open(name, 'w', format='webm') as movie:
    track = movie.add_stream('libvpx-vp9', rate=int(fps))
    codec = track.codec_context
    codec.pix_fmt = 'yuv444p'
    codec.bit_rate = 0
    codec.options = {'crf': '10', 'cpu-used': '5', 'row-mt': '1', 'deadline': 'good'}
    for index in range(int(count)):
        length, = struct.unpack('>I', sys.stdin.buffer.read(4))
        with Image.open(io.BytesIO(sys.stdin.buffer.read(length))) as image:
            if not index:
                codec.width, codec.height = image.size
            frame = av.VideoFrame.from_image(image.convert('RGB'))
            frame.pts = index
            movie.mux(track.encode(frame))
    movie.mux(track.encode())
