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
local function readImage()
  local image = Image(sprite.spec)
  image.bytes = assert(pixels:read(timeline.width * timeline.height * 4))
  return image
end
app.transaction('Import original frames', function()
  local base, repair
  if #timeline.repaired > 0 then
    layer.isVisible = false
    base = sprite:newLayer()
    base.name = 'Base'
    repair = sprite:newLayer()
    repair.name = 'Repair'
  end
  for i, ms in ipairs(timeline.durations) do
    local frame = i == 1 and sprite.frames[1] or sprite:newEmptyFrame()
    -- Lua converts seconds to integer ms by truncation. 1.001 * 1000 can be
    -- 1000.999..., so aim just inside the requested millisecond.
    frame.duration = (ms + 0.01) / 1000
    assert(math.floor(frame.duration * 1000 + 0.5) == ms, 'Cannot represent frame duration')
    local image = readImage()
    sprite:newCel(layer, frame, image)
    if timeline.repaired[i] then
      sprite:newCel(base, frame, readImage())
      sprite:newCel(repair, frame, readImage())
    elseif base then
      sprite:newCel(base, frame, image)
    end
  end
  local tag = sprite:newTag(1, #timeline.durations)
  tag.name = timeline.tag
  tag.repeats = timeline.repeats
end)
pixels:close()
sprite:saveAs(file('sprite.aseprite'))
