Make the PR. From the session:

- Uploads with an emoji in the filename crash the thumbnail job, and the photo never gets a preview.
- The job now encodes the filename before it builds the thumbnail path.
- Names are encoded and not stripped, because two photos can differ only by their emoji.
- Generating the 212 previews missing from past uploads is not done. It waits on ops picking a quiet window for the batch.
- Uploaded `🌊 beach.jpg` in the dev server, and its preview showed up in the album.
- ruff and pytest pass in CI.
