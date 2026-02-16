# xapi - X/Twitter API v2 CLI

Full-featured command-line tool for X (Twitter) using API v2.

## Install

```bash
# Clone or copy the xapi folder
cd xapi

# Link globally (optional)
npm link

# Or run directly
node xapi.js <command>
```

## Setup

1. Get API credentials from https://developer.x.com
2. Set environment variables:

```bash
export TWITTER_API_KEY="your-api-key"
export TWITTER_API_SECRET="your-api-secret"
export TWITTER_ACCESS_TOKEN="your-access-token"
export TWITTER_ACCESS_TOKEN_SECRET="your-access-token-secret"
```

Or add to your OpenClaw config.

## Usage

```bash
# Account
xapi me                               # Get account info

# Posting
xapi post "Hello world!"              # Post a tweet
xapi reply <tweet_id> "Nice!"         # Reply to a tweet

# Reading
xapi read <tweet_id>                  # Read a specific tweet
xapi timeline [count]                 # Your recent tweets
xapi mentions [count]                 # Your mentions
xapi search "query" [count]           # Search tweets

# Engagement
xapi follow @username                 # Follow a user
xapi following [count]                # List who you follow
xapi likers <tweet_id>                # Who liked a tweet

# Communities
xapi communities "query" [count]      # Search communities
xapi community <id>                   # Community details
```

## Examples

```bash
# Post about a new feature
xapi post "Just shipped v2.0! 🚀 #buildinpublic"

# Find music producers to follow
xapi search "beatmaker producer" 20

# Discover communities
xapi communities "music production" 10

# Engage with a tweet
xapi reply 1234567890123456789 "Great insight! 💡"
```

## Pricing

X API uses pay-per-use credits. See [SKILL.md](./SKILL.md) for full pricing details.

## License

MIT
