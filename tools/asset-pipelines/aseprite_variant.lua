-- Run on a source opened by Aseprite in batch mode. Always save to a new file.
local sprite = assert(app.activeSprite, 'Open an RGB .aseprite file first')
local args = app.params
local target = assert(args.out, 'Specify --script-param out=variant.aseprite')
assert(app.fs.fileExtension(target):lower() == 'aseprite', 'Use an .aseprite output')
assert(not app.fs.isFile(target), 'Choose a new file to protect existing artwork')
assert(args.layer or args.frame, 'Supply a layer with replacements or a frame with its duration')

local function rgb(hex)
  assert(hex:match('^%x%x%x%x%x%x$'), 'Expected six hexadecimal RGB digits')
  return app.pixelColor.rgba(tonumber(hex:sub(1,2),16), tonumber(hex:sub(3,4),16), tonumber(hex:sub(5,6),16), 255)
end

local function findLayer(layers, name, found)
  for _, item in ipairs(layers) do
    if item.isGroup then
      found = findLayer(item.layers, name, found)
    elseif item.name == name then
      assert(not found, 'Layer name is ambiguous')
      found = item
    end
  end
  return found
end

local changed = 0
app.transaction('Create art variant', function()
  if args.layer then
    assert(sprite.colorMode == ColorMode.RGB, 'Recoloring requires RGB mode')
    local layer = assert(findLayer(sprite.layers,args.layer), 'Layer not found')
    assert(not layer.isTilemap and layer.isEditable, 'Choose an unlocked image layer')
    local mapping = {}
    for entry in assert(args.replace, 'Supply replace=RRGGBB:RRGGBB,...'):gmatch('[^,]+') do
      local src,dst = entry:match('^(%x+):(%x+)$')
      assert(src and dst, 'Expected replace=RRGGBB:RRGGBB,...')
      mapping[rgb(src)] = rgb(dst)
    end
    local visited = {}
    for _,cel in ipairs(layer.cels) do
      local image = cel.image
      if not visited[image.id] then
        visited[image.id] = true
        local copy = image:clone()
        for pixel in copy:pixels() do
          local color = mapping[pixel()]
          if color and color ~= pixel() then pixel(color); changed = changed + 1 end
        end
        image:drawImage(copy,Point(0,0),255,BlendMode.SRC)
      end
    end
    assert(changed>0, 'No matching opaque pixels in selected layer')
  end
  if args.frame then
    local frame = assert(math.tointeger(args.frame), 'Specify a one-based frame number')
    local ms = assert(math.tointeger(args.ms), 'Specify the new integer duration in ms')
    assert(frame >= 1 and frame <= #sprite.frames and ms>0 and ms<=65535, 'Frame or duration outside range')
    sprite.frames[frame].duration = ms/1000
  end
end)
sprite:saveAs(target)
print('Saved '..target..' with '..changed..' recolored pixels')
