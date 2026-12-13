# Previz greybox frames (three.js)
Blocky three.js layouts that fix composition, poses and camera for each film shot; each PNG is the image condition for the video generator.
Run from video/: `nice -n 10 node previz/render.mjs [shot_id]` (WebGL via the cached Playwright headless shell + SwiftShader).
Output: previz/frames/<id>_start.png and <id>_end.png (END = same framing pushed in 6%), 1920x1080.
Shots (defined in scenes.js, page in index.html):
- carry_in: mustard-coat woman, from behind, climbing the 3-step stoop to the lit pantry doorway with a grocery crate.
- hand_bag: folding table at the doorway; woman (profile, facing camera-left) hands a kraft bag to a dark-coat neighbor, second neighbor waits.
- stock_shelf: inside the pantry, wide: 5-row shelf wall, two figures lifting bags from a table onto shelves, warm window right.
