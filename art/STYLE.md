# Sprite style

Every object sprite is one SVG file following these rules exactly. The reference sheet
`art/reference.png` shows sprites that follow them; new sprites must look like they belong on it.

- Tight `viewBox` at 200 units per world unit of the object's in-game size (a 0.5 × 1.0 candle is
  `0 0 100 200`), transparent background, object filling the box. Outlines then look the same on
  every object in the game.
- Strict side view (orthographic, like a 2D platformer), no perspective, no ground shadow.
- Every shape has `stroke="#2b2118" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`.
  Small inner details may use `stroke-width="4"`. No other stroke widths.
- Flat fills only, from this palette: `#ff6b6b #ffa94d #ffd43b #8ce99a #63e6be #74c0fc #b197fc #f783ac
  #fff4e6 #e9ecef #adb5bd #868e96 #c08457 #8d5a3b #2f9e44`. Pick the palette color closest to the object's real color.
- Shading: exactly one darker shade shape on the lower-right of the main body, `fill="#000" opacity="0.15"`, no stroke.
- Highlight: one or two small rounded white shapes on the upper-left, `fill="#fff" opacity="0.7"`, no stroke.
- Chunky, slightly rounded, friendly proportions. Corners rounded. Few shapes (under 25 elements).
- No faces on objects. Exception: animal-shaped toys get one simple eye: a `#2b2118` dot with a tiny white dot highlight.
- Keep the parts that matter for gameplay clearly visible (levers, handles, buttons, blades, flames).
- No text, no gradients, no filters.
