# Cluster Upgrade Notes

We upgraded the staging cluster last week and the only real surprise was that a couple of the older ingress controllers needed their annotations rewritten.

Production goes next, and the plan is basically the same as staging except that we will do it one availability zone at a time to be safe.

The Kubernets version we land on is 1.34, which gets us the sidecar container support the data team has been asking about.
