terraform {
  backend "s3" {
    bucket       = "ben-drucker-terraform-state-agents"
    key          = "claude/terraform.tfstate"
    region       = "us-east-1"
    use_lockfile = true
  }
}
