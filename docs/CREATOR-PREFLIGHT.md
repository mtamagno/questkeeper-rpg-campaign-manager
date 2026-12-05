# Check and package an extension

Copy the original example in `tools/campaign-manager/examples/original-paper` into a dedicated source directory.
Run the following command locally or as a pull request or release check.

```sh
node tools/campaign-manager/package-extension.mjs tools/campaign-manager/examples/original-paper 1.2.1
```

Add a new output filename outside the source directory to write the archive. Omitting it only prints
the requested permissions, source and license for every file and a SHA-256 pin. A fourth argument
can supply an installed dependency map. Keep private sources and artifacts on your device.
The Manager lifecycle reviewer accepts this JSON archive with its independently verified checksum.
No install or upload takes place.

Inventory every file under `files` with its exact relative path, source and license. Images need
alt text or an explicit decorative flag. Declare per-file permission use in `permissions` and in
the manifest. These declarations require code review for executable packages. Data entries declare
each text style's foreground/background in six-digit RGB. The checker uses the normal-text threshold
in [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
The checks cover the declared palette and common credential patterns. Inspect the final content
and rights before sharing. Text uses UTF-8 and LF, and metadata and paths have stable ordering.
