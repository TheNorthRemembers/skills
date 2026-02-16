---
name: xapi
description: X/Twitter API v2 tool for posting, searching, following, and exploring communities. Supports OAuth 1.0a with pay-per-use pricing.
metadata:
  openclaw:
    requires:
      env: [TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_TOKEN_SECRET]
---

# X API v2 Tool (xapi)

Full-featured X/Twitter CLI using API v2 with OAuth 1.0a authentication.

## Setup

1. Create an X Developer account at https://developer.x.com
2. Create a project and app
3. Generate OAuth 1.0a keys (API Key, API Secret, Access Token, Access Token Secret)
4. Add to OpenClaw config or environment

## Commands

```bash
# Account
xapi me                               # Get account info

# Posting
xapi post "Your tweet text"           # Post a new tweet
xapi reply <tweet_id> "Your reply"    # Reply to a tweet

# Reading
xapi read <tweet_id>                  # Read a specific tweet
xapi timeline [count]                 # Get your recent tweets
xapi mentions [count]                 # Get your mentions
xapi search "query" [count]           # Search recent tweets

# Engagement
xapi follow @username                 # Follow a user
xapi following [count]                # List who you follow
xapi likers <tweet_id>                # See who liked a tweet

# Communities
xapi communities "query" [count]      # Search X Communities
xapi community <id>                   # Get community details
```

## Examples

```bash
# Post a tweet
xapi post "Just shipped a new feature! 🚀"

# Reply to someone
xapi reply 1234567890 "Great point! Here's my take..."

# Search for music producers
xapi search "beatmaker producer" 15

# Find communities to join
xapi communities "music production" 10

# Follow relevant accounts
xapi follow @FL_Studio
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| TWITTER_API_KEY | OAuth 1.0a Consumer Key |
| TWITTER_API_SECRET | OAuth 1.0a Consumer Secret |
| TWITTER_ACCESS_TOKEN | OAuth 1.0a Access Token |
| TWITTER_ACCESS_TOKEN_SECRET | OAuth 1.0a Access Token Secret |

## X API Pricing (as of 2026)

X API now uses **pay-per-use credit-based pricing**. No subscriptions required!

### How It Works
- **Purchase credits** upfront in the Developer Console
- **Pay only for what you use** - no monthly caps
- **Deduplication** - same resource requested twice in 24hrs = charged once
- **Set spending limits** to avoid surprise bills

### What Gets Billed
| Resource | Notes |
|----------|-------|
| Post lookups | GET /2/tweets |
| Search | Recent search (7 days), Full-archive |
| Timelines | User posts, mentions |
| Engagement | Likes, bookmarks |
| Streaming | Unique posts delivered |

**Only successful responses are billed.** Failed requests = no charge.

### Rate Limits (Still Apply!)
Rate limits are separate from billing:

| Endpoint | Per App (15 min) | Per User (15 min) |
|----------|------------------|-------------------|
| GET /2/tweets | 3,500 | 5,000 |
| GET /2/tweets/:id | 450 | 900 |
| Search recent | 450 | 300 |
| POST /2/tweets | 10,000/day | 100 |

### Legacy Tiers (If Available)
Some accounts may still have access to legacy subscription plans:
- **Free**: 500 posts/mo, 100 reads/mo (testing only)
- **Basic** ($200/mo): 50K posts/mo, 15K reads/mo
- **Pro** ($5,000/mo): 300K posts/mo, 1M reads/mo

**Recommendation**: Use pay-per-use credits for flexibility. Start small, scale as needed.

### Cost Control Tips
1. Enable **auto-recharge** with a low threshold
2. Set **spending limits** per billing cycle
3. Use the **Usage endpoint** to monitor consumption:
   ```bash
   curl "https://api.x.com/2/usage/tweets" -H "Authorization: Bearer $TOKEN"
   ```

## Notes

- Rate limits apply (429 errors = wait and retry)
- Communities API is read-only (search/view, no join/post via API)
- Credentials can be in env vars or OpenClaw config
- Deduplication resets at midnight UTC
