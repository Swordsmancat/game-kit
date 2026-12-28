-- Batch import of full-canvas RGBA frames staged by art_aseprite.py.
local root = assert(app.params.root)
local function file(name) return app.fs.joinPath(root, name) end
local info = assert(io.open(file('timeline.json'), 'rb'))
local timeline = json.decode(info:read('*a'))
info:close()

local sprite = Sprite(timeline.width, timeline.height, ColorMode.RGB)
local layer = sprite.layers[1]
layer.name = 'Source'
local pixels = assert(io.open(file('pixels.rgba'), 'rb'))
app.transaction('Import original frames', function()
  for i, ms in ipairs(timeline.durations) do
    local frame = i == 1 and sprite.frames[1] or sprite:newEmptyFrame()
    -- Lua converts seconds to integer ms by truncation. 1.001 * 1000 can be
    -- 1000.999..., so aim just inside the requested millisecond.
    frame.duration = (ms + 0.01) / 1000
    assert(math.floor(frame.duration * 1000 + 0.5) == ms, 'Cannot represent frame duration')
    local image = Image(sprite.spec)
    image.bytes = assert(pixels:read(timeline.width * timeline.height * 4))
    sprite:newCel(layer, frame, image)
  end
  local tag = sprite:newTag(1, #timeline.durations)
  tag.name = timeline.tag
  tag.repeats = timeline.repeats
end)
pixels:close()
sprite:saveAs(file('sprite.aseprite'))
