# Plan: Move Image Resizing to a Queue

Resizing runs inline in `POST /uploads`, so a 40 MB upload holds the request for 6 to 9 seconds and the load balancer times out on large ones.

## Changes

- `uploads/handler.ts`: store the original, enqueue `resize` with the object key, and return 202 with the upload id.
- `jobs/resize.ts`: new worker that reads the original, writes the three sizes, and marks the upload `ready`.
- `web/UploadPreview.tsx`: poll `GET /uploads/:id` until `ready`, showing the original meanwhile.

## Verification

- A 40 MB upload returns in under 500 ms.
- The worker test covers a corrupt image, which marks the upload `failed` rather than retrying forever.

## Risks

Existing clients expect 201 with the sizes inline. The mobile app's version 5.2 and older read `sizes.thumb` from the response.
