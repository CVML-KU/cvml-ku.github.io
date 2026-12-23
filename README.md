# CVMI-KU lab website

The [Computer Vision and Machine Intelligence Lab](https://cvml-ku.github.io/) at Khalifa University maintains this static website and its [publication archive](https://cvml-ku.github.io/publications.html).

## Local preview

Requires Node.js 22 or newer.

1. Open a terminal in this folder.
2. Run npm install to install development dependencies.
3. Run npm run dev.
4. Open http://127.0.0.1:4173 in a browser.

The dev command builds the site and watches the source, data, and public asset directories. Refresh the browser after edits. Use Ctrl+C to stop.

For a static build, run npm run build. The complete website is written to dist/. The generated output includes all publication and people content directly in HTML and works without a database or external account.

## Managing publications

Run `npm run manage` in this folder and open [the local manager](http://127.0.0.1:4174/). It listens on the loopback interface. You can keep `npm run dev` running in a second terminal. Public pages only use files in `dist/`.

1. Use **Import** with an arXiv ID, abstract or PDF link, DOI or doi.org link. The manager requests public metadata from arXiv or Crossref. Use **Add publication** for manual entry. Check the official title, venue, year and author order before applying.
2. Choose the research area, add any verified resource links and optionally upload a JPEG, PNG or WebP (up to 16 MB). Provide a description of the figure. The editor creates a WebP thumbnail and a larger copy up to 4096 pixels. Keep the original if you may need a different crop.
3. Choose **Apply to draft**. Duplicates are checked by stable ID, normalized title, DOI, arXiv ID and matching paper links. When a preprint is accepted, edit the existing record or import a matching DOI and review the update. Set the venue, year and optional track, keep the arXiv link, and use the official publication spellings. Papers under review are eligible only with a public arXiv record. New preprints require online verification.
4. Use the stars to choose exactly six homepage papers. To swap one, unstar it and star its replacement. The **Homepage** filter and the public selection show the newest papers first. Enter the conference month for conference papers and publication month for journals. Papers without a month follow dated papers from the same year. Ties follow selection order. The four introductory research panels are independent of these selections.
5. **Preview site** builds an isolated copy and offers links to both pages. **Save changes** asks for confirmation, saves the records and rebuilds the local site. Refresh [the homepage](http://127.0.0.1:4173/) or [the archive](http://127.0.0.1:4173/publications.html). Until saved, draft edits are held in the current browser tab. Only imports and preprint verification require internet access.
6. **Edit → Remove** removes a record from the draft. A paper used by a research panel needs a replacement panel in `data/site.json` before it can be removed. Restart the manager if you change site settings, templates or assets outside the manager.

Each save preserves the previous source folders in `.local/publication-backups/`. To restore a prior library, stop the local servers, move the current `data/publications/` to a safe location and copy the chosen timestamped backup to `data/publications/`. Rebuild and run `npm run check`. Only the local manager can edit records. No manager files, drafts or backups go into the public output.

### Library format

Each `data/publications/<year>/<stable-id>/` directory holds `metadata.json` and generated `citation.bib`. A paper with a figure also has `thumbnail.webp`. Earlier originals remain in `public/assets/` and uploads use `figure.webp` beside the metadata. The six records with numeric `featured` positions supply the homepage, with `featured` breaking ties in year and month. The full archive sorts years newest first and uses title order within each year because exact dates are incomplete.

BibTeX entries are generated from the saved authors, title, citation type, venue, year, paper URL and known identifiers. The archive includes expandable citations, copy buttons and individual downloads. If editing metadata by hand, run `npm run citations` to refresh source citations, then rebuild. Keep the directory name aligned with the year and stable ID. Use `publications.html#paper-<id>` for persistent links.

## Editing other content

- `data/site.json` contains the lab identity, contact details, seven research fields, homepage panels and publication topics.
- `data/publications/` holds the publication library described above.
- data/people.json: current team members, roles, portrait filenames, and profile links, shown in one grid.
- data/alumni.json: compact alumni entries with names, optional current affiliations, and optional profile URLs.
- public/assets/: research figures, portraits, the supplied lab logo, and self-hosted fonts.
- src/: shared page template, home sections, styling, and browser interactions.
- `src/vision.html` groups four linked panels from the lab’s publications.
- scripts/build.mjs: reusable paper and person rendering.

The People section uses the current roster in `data/people.json`. Display names follow official publication spellings. Only supplied profile links and photos appear. Profiles without photos use initials.

To add a team member, copy an entry in `data/people.json` and update the ID, name, role, optional affiliation, image, links and source. For `image` set to `person.jpg`, save a resized portrait as `public/assets/previews/person.jpg.webp` and add that preview to the exceptions in `.gitignore`. Keep originals outside the repository. Set `image` to null for initials. The team grid orders roles from principal investigator through postdoctoral researchers, PhD students, master's students and research associates.

Add alumni to `data/alumni.json` using `id` and `name`, with optional `affiliation` and `url` fields. The Alumni section appears beneath the team grid only when the list contains entries.

Project, GitHub, PDF, Dataset, Weights and Demo links appear only when supplied. Titles open a verified project page or the paper. The build generates no automatic project pages. A document icon opens the paper directly when a research figure is unavailable.

## Design and imagery

Newsreader sets the headings and Inter sets the navigation, body copy, paper details and profile links. Both fonts ship locally. The [Frontend Design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design) informed the layout and typography. The [Web Design Guidelines skill](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) informed the keyboard, motion, and responsive checks. The site has no dependency on either skill.

The homepage features original panels from DERA, DyCON, the flare combustion efficiency study and AerialYield-B2D. Each links to the corresponding paper card and its full figure. The animated sweep over the X-ray is decorative. Reduced motion disables the sweep and pointer tilt.

To change a panel, edit `featuredFigures` in `data/site.json`. Each entry uses a publication ID, a caption, alt text and a `panel` rectangle given as `[left, top, width, height]` in pixels of the original figure. The preview script below saves each crop as a lossless WebP named `<paper-id>-panel.webp`. Run it again after changing a rectangle or source figure.

The separate research field selector uses six AI-generated illustrations and a decorative audio waveform. The original publication figure sources are recorded in `public/assets/asset-sources.json`.

In data/site.json, each research field has a short label for the selector and a full name for the heading. Choose a field with a click or the keyboard. On phones each description opens below its label. With JavaScript disabled all descriptions appear together.

Profile previews and the four research panels live in `public/assets/previews/`. Publication thumbnails live with their records. To refresh these files after replacing source assets, run `node scripts/preview-assets.mjs` with ImageMagick 7 installed, then rebuild. Normal builds use the included previews and require only Node.

## Review artifacts

- docs/wireframe.svg: the original planning wireframe. Refer to the browser screenshots for the current design.
- .qa/: desktop and mobile screenshots produced by the browser check.

## Verification

- npm run build — create the static output.
- npm run check — validate metadata, figures, local references, relative paths, headings, and font format.
- npm run test:browser — check both public pages using Microsoft Edge and Playwright.
- npm run test:manager — exercise imports, duplicate detection, preview, editing, backups and removal in a temporary copy with offline metadata fixtures.

The browser check starts and stops its own local servers. It tests a nested URL path to ensure assets also work when the site is eventually hosted under a repository subdirectory.

## Publishing with GitHub Pages

Select **GitHub Actions** in the repository’s **Settings → Pages**. The [Pages workflow](https://github.com/CVML-KU/cvml-ku.github.io/actions/workflows/pages.yml) uses Node.js 24 to build and validate pull requests. Merging or pushing changes to `main` publishes the checked `dist/` folder. You can also run the workflow manually on `main`.

Save edits in the local manager, run `npm run build` and `npm run check`, then review the changes with Git. Commit the updated publication folders, including thumbnails and citations, and open a pull request. Local saves do not publish changes. This repository is public. Keep private notes, raw portraits, credentials and drafts out of commits. The manager runs only on the local machine.

Research figures retain their original source URLs in public/assets/asset-sources.json. The SIL Open Font Licenses are included in public/assets/OFL-Inter.txt and public/assets/OFL-Newsreader.txt.
