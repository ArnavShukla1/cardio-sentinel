# Guidelines for RAG

`index.json` is committed: the app works from a fresh clone with no rebuild. It contains copyrighted
guideline text, so it must stay in a private repo. The source PDFs and parsed pages stay local (gitignored).

To change the sources and rebuild:

1. Put the PDFs in `data/guidelines/raw/` with the file names in `GUIDELINES` (`src/backend/rag/guidelines.ts`).
   Download links are there too. The two onlinecjc.ca articles block scripts: download them in a browser
   ("Download PDF" on the article page) and keep the downloaded file names (`PIIS0828282X2301841X.pdf`, ...) as listed in `GUIDELINES`.
2. Install poppler (`sudo apt install poppler-utils`, `brew install poppler`).
3. `npx tsx --env-file=.env.local scripts/index-guidelines.ts`. Missing PDFs are skipped. Each page is
   parsed once (Cohere parse, cached in `data/guidelines/text/`); reruns only re-embed.
4. Restart the app after rebuilding: a running server keeps the index it loaded.
