# Put a discovery on a map

Open a location in the Campaign Manager. Upload its map and save. Open **Atlas discoveries**,
expand an existing clue or **Add discovery**, enter its title and description in your campaign
languages and choose its supporting session. An unused new row stays empty. Saving a new row
appends it after all existing discoveries so older timeline links keep working.

Choose **Annotated image**, then enter horizontal and vertical positions as percentages measured
from the top left of that exact image. For example, 25 and 50 places the marker a quarter of the
way across and halfway down. Select **No marker** to keep a text-only clue. Uploading another image
preserves the original map. Choose the NPCs and gallery images that support this discovery and
save the location. In the Companion, selecting a numbered marker moves keyboard focus to the
corresponding clue. From there the reader can open the chapter, a person's profile or the image.

For assisted authoring, include only discoveries revealed to the party. Use a marker only when
the GM can identify that exact point on the published map. Guessed coordinates, secret GM clues
and unencountered NPCs must stay out of public data. A discovery supports an optional
`marker: { imageUrl, x, y }`, an array of existing `npcIds`, and `galleryUrls` from the same
location’s images. A text-only discovery remains valid.
