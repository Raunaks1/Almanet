# Jake's Resume — original template proof

This proof uses the MIT-licensed LaTeX edition by Jake Gutierrez, based on Sourabh Bajaj's resume. The original source was obtained from the [published Overleaf template](https://www.overleaf.com/latex/templates/jakes-resume/syzfjbzwjncs). The published PDF from that page is included as the reference.

## Files

| File | Purpose |
| --- | --- |
| original.tex | Original source from the Overleaf edition |
| overleaf-reference.pdf | Published reference |
| local-original.pdf | Local compilation of original.tex |
| fictional.tex | Fictional content inserted into the original preamble and commands |
| fictional.pdf | Local compilation of the fictional source |
| comparison.png | Side-by-side rendering of reference and local original |
| comparison.json | Measured PDF and rendering comparison |
| LICENSE-Jake.txt | MIT notice from Jake's source repository |
| LICENSE-Sourabh.txt | MIT notice from the ancestor repository |

License sources: [Jake's repository](https://github.com/jakegut/resume) and [Sourabh's repository](https://github.com/sb2nov/resume).

## Compilation

The proof was built locally on macOS with pdfTeX 3.141592653-2.6-1.40.29 (TeX Live 2026), kpathsea 6.4.2, and LaTeX2e 2026-11-01. The environment used the [TinyTeX-1 macOS release v2026.12.04](https://github.com/rstudio/tinytex-releases/releases/tag/v2026.12.04), verified against the GitHub release SHA-256 digest. Additional dependencies were installed into the temporary TeX tree using tlmgr: preprint, titlesec, marvosym, enumitem, fancyhdr, babel-english (and its hyphen-english dependency).

In a TeX environment containing those packages, compile each source twice from this directory:

```sh
pdflatex -no-shell-escape -halt-on-error -interaction=nonstopmode -jobname=local-original original.tex
pdflatex -no-shell-escape -halt-on-error -interaction=nonstopmode -jobname=local-original original.tex
pdflatex -no-shell-escape -halt-on-error -interaction=nonstopmode fictional.tex
pdflatex -no-shell-escape -halt-on-error -interaction=nonstopmode fictional.tex
```

## Results

- Both original PDFs are one US Letter page (612 × 792 PDF points).
- The 89 nonempty PDF text spans have matching text. The normalized complete extracted text also matches.
- All three original PDF hyperlink destinations match.
- Maximum difference of matched text span coordinates and dimensions is 0.01091 PDF points.
- Dark-pixel intersection-over-union is 99.90556%, measured by rendering both PDFs at 144 DPI using PDF.js and a canvas, then thresholding each pixel's red channel at 180. This measures the overlap of foreground ink and excludes the common white background.
- The fictional resume is one US Letter page, has two links, and contains the fictional name Mira Vale. Its layout uses the original macros, typography and spacing.
- Both PDFs were visually checked. No clipping, overlaps, missing characters, or overfull boxes were observed. The original source produces font-shape substitution and small footskip warnings from LaTeX. These warnings were retained to preserve fidelity.

The portable renderer was installed under /private/tmp/almanet-jake-proof. This proof concerns local generation of editable content in the original LaTeX design. Production rendering, editor integration, and further templates are separate implementation steps.

## Almanet renderer comparison (2026-12-30)

`editor-comparison.png` records the earlier comparison between `fictional.tex` and Almanet's original browser rendering. Those files document the upstream layout.

## Current editor layout

`almanet-preview.png` shows the new draft with editor prompts. The picker uses `public/resume-tex/jakes.png` and `public/resume-tex/jakes.pdf` for the filled example. The live preview and PDF export share the layout in `src/lib/resume/guidedLayout.ts` and `src/lib/resume/originals/jakeLayout.tex`. Only the new-resume editor enables prompts.

`tests/templateCompiler.test.ts` uses the bundled pdfTeX assets to check the section positions against the supplied screenshot, the edit targets, hidden entries, text formatting, and PDF output.
