---
fail: [observation, no-padding]
---
Title: nginx: raise the upload body limit to 50 MB

Uploads were rejected. This raises the limit.

## Evidence

```
$ nginx -t
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
```

Not verified: the config test, which CI runs.
