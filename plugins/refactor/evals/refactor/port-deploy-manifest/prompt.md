The notifier service has its own size parser in `services/notifier/src/size.ts`. Move it onto `@relay/bytes`, which `services/uploads` already uses, so there's one parser for sizes.
