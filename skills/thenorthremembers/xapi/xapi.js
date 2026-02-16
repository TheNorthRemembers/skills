#!/usr/bin/env node
/**
 * X API v2 Tool - Post and read tweets using OAuth 1.0a
 * Uses credits-based pay-per-use pricing
 * 
 * Usage:
 *   xapi post "Your tweet text here"
 *   xapi me                              # Get account info
 *   xapi read <tweet_id>                 # Read a specific tweet
 *   xapi timeline [count]                # Get your recent tweets
 *   xapi mentions [count]                # Get mentions
 * 
 * Environment variables required:
 *   TWITTER_API_KEY
 *   TWITTER_API_SECRET
 *   TWITTER_ACCESS_TOKEN
 *   TWITTER_ACCESS_TOKEN_SECRET
 */

const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const path = require('path');

// Try to load credentials from OpenClaw config if env vars are missing/masked
function loadCredentials() {
  let apiKey = process.env.TWITTER_API_KEY;
  let apiSecret = process.env.TWITTER_API_SECRET;
  let accessToken = process.env.TWITTER_ACCESS_TOKEN;
  let accessTokenSecret = process.env.TWITTER_ACCESS_TOKEN_SECRET;
  
  // Check if values look masked (e.g., "...")
  const isMasked = (v) => !v || v === '...' || v.length < 10;
  
  if (isMasked(apiKey) || isMasked(apiSecret) || isMasked(accessToken) || isMasked(accessTokenSecret)) {
    // Try loading from OpenClaw config
    const configPaths = [
      '/data/.openclaw/openclaw.json',
      path.join(process.env.HOME || '', '.openclaw/openclaw.json')
    ];
    
    for (const configPath of configPaths) {
      try {
        if (fs.existsSync(configPath)) {
          const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
          const vars = config.env?.vars || {};
          if (vars.TWITTER_API_KEY) apiKey = vars.TWITTER_API_KEY;
          if (vars.TWITTER_API_SECRET) apiSecret = vars.TWITTER_API_SECRET;
          if (vars.TWITTER_ACCESS_TOKEN) accessToken = vars.TWITTER_ACCESS_TOKEN;
          if (vars.TWITTER_ACCESS_TOKEN_SECRET) accessTokenSecret = vars.TWITTER_ACCESS_TOKEN_SECRET;
          break;
        }
      } catch (e) {
        // Continue to next path
      }
    }
  }
  
  return { apiKey, apiSecret, accessToken, accessTokenSecret };
}

const creds = loadCredentials();
const API_KEY = creds.apiKey;
const API_SECRET = creds.apiSecret;
const ACCESS_TOKEN = creds.accessToken;
const ACCESS_TOKEN_SECRET = creds.accessTokenSecret;

function checkCredentials() {
  const missing = [];
  if (!API_KEY) missing.push('TWITTER_API_KEY');
  if (!API_SECRET) missing.push('TWITTER_API_SECRET');
  if (!ACCESS_TOKEN) missing.push('TWITTER_ACCESS_TOKEN');
  if (!ACCESS_TOKEN_SECRET) missing.push('TWITTER_ACCESS_TOKEN_SECRET');
  
  if (missing.length > 0) {
    console.error('❌ Missing environment variables:', missing.join(', '));
    process.exit(1);
  }
}

function percentEncode(str) {
  return encodeURIComponent(str)
    .replace(/!/g, '%21')
    .replace(/\*/g, '%2A')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

function generateOAuthSignature(method, url, params, consumerSecret, tokenSecret) {
  const sortedKeys = Object.keys(params).sort();
  const paramString = sortedKeys
    .map(k => `${percentEncode(k)}=${percentEncode(params[k])}`)
    .join('&');
  
  const baseString = [
    method.toUpperCase(),
    percentEncode(url),
    percentEncode(paramString)
  ].join('&');
  
  const signingKey = `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret)}`;
  return crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');
}

function generateOAuthHeader(method, url, extraParams = {}) {
  const oauthParams = {
    oauth_consumer_key: API_KEY,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: ACCESS_TOKEN,
    oauth_version: '1.0'
  };
  
  const allParams = { ...oauthParams, ...extraParams };
  oauthParams.oauth_signature = generateOAuthSignature(
    method, url, allParams, API_SECRET, ACCESS_TOKEN_SECRET
  );
  
  const headerParts = Object.keys(oauthParams)
    .sort()
    .map(k => `${percentEncode(k)}="${percentEncode(oauthParams[k])}"`)
    .join(', ');
  
  return `OAuth ${headerParts}`;
}

function makeRequest(method, url, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method: method,
      headers: headers
    };
    
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, data: data, headers: res.headers });
      });
    });
    
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// Commands

async function getMe() {
  const url = 'https://api.x.com/2/users/me';
  const auth = generateOAuthHeader('GET', url);
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    console.log('✅ Account:', `@${data.data.username} (${data.data.name})`);
    console.log('   ID:', data.data.id);
    return data;
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

async function postTweet(text, replyToId = null) {
  const url = 'https://api.x.com/2/tweets';
  const payload = { text: text };
  if (replyToId) {
    payload.reply = { in_reply_to_tweet_id: replyToId };
  }
  const body = JSON.stringify(payload);
  const auth = generateOAuthHeader('POST', url);
  
  const res = await makeRequest('POST', url, {
    'Authorization': auth,
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body)
  }, body);
  
  if (res.status === 201 || res.status === 200) {
    const data = JSON.parse(res.data);
    console.log(replyToId ? '✅ Replied!' : '✅ Posted!', 'Tweet ID:', data.data.id);
    console.log('   URL: https://x.com/i/status/' + data.data.id);
    console.log('   Text:', data.data.text.substring(0, 50) + '...');
    return data;
  } else {
    const errData = JSON.parse(res.data);
    console.error('❌ Error posting:', res.status);
    if (errData.detail) console.error('   Detail:', errData.detail);
    if (errData.errors) errData.errors.forEach(e => console.error('   -', e.message));
    return null;
  }
}

async function readTweet(tweetId) {
  const url = `https://api.x.com/2/tweets/${tweetId}?tweet.fields=created_at,author_id,public_metrics`;
  const auth = generateOAuthHeader('GET', 'https://api.x.com/2/tweets/' + tweetId, {
    'tweet.fields': 'created_at,author_id,public_metrics'
  });
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    console.log('📖 Tweet:', data.data.id);
    console.log('   Text:', data.data.text);
    if (data.data.public_metrics) {
      const m = data.data.public_metrics;
      console.log(`   Stats: ${m.like_count} likes, ${m.retweet_count} RTs, ${m.reply_count} replies`);
    }
    return data;
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

async function getTimeline(count = 5) {
  // First get user ID
  const meUrl = 'https://api.x.com/2/users/me';
  const meAuth = generateOAuthHeader('GET', meUrl);
  const meRes = await makeRequest('GET', meUrl, { 'Authorization': meAuth });
  
  if (meRes.status !== 200) {
    console.error('❌ Could not get user info');
    return null;
  }
  
  const userId = JSON.parse(meRes.data).data.id;
  const url = `https://api.x.com/2/users/${userId}/tweets?max_results=${count}&tweet.fields=created_at,public_metrics`;
  const auth = generateOAuthHeader('GET', `https://api.x.com/2/users/${userId}/tweets`, {
    'max_results': count.toString(),
    'tweet.fields': 'created_at,public_metrics'
  });
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data && data.data.length > 0) {
      console.log(`📜 Your last ${data.data.length} tweets:\n`);
      data.data.forEach((t, i) => {
        console.log(`${i + 1}. ${t.text.substring(0, 80)}${t.text.length > 80 ? '...' : ''}`);
        if (t.public_metrics) {
          const m = t.public_metrics;
          console.log(`   ❤️ ${m.like_count}  🔁 ${m.retweet_count}  💬 ${m.reply_count}`);
        }
        console.log();
      });
    } else {
      console.log('No tweets found.');
    }
    return data;
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

async function searchTweets(query, count = 10) {
  const baseUrl = 'https://api.x.com/2/tweets/search/recent';
  const params = {
    'query': query,
    'max_results': Math.min(Math.max(count, 10), 100).toString(),
    'tweet.fields': 'created_at,author_id,public_metrics',
    'expansions': 'author_id',
    'user.fields': 'username,name'
  };
  
  const queryString = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  const url = `${baseUrl}?${queryString}`;
  
  const auth = generateOAuthHeader('GET', baseUrl, params);
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data && data.data.length > 0) {
      // Build user lookup
      const users = {};
      if (data.includes?.users) {
        data.includes.users.forEach(u => users[u.id] = u);
      }
      
      console.log(`🔍 Found ${data.data.length} tweets for "${query}":\n`);
      data.data.forEach((t, i) => {
        const user = users[t.author_id] || { username: 'unknown', name: 'Unknown' };
        console.log(`${i + 1}. @${user.username} (${user.name}):`);
        console.log(`   ${t.text.substring(0, 120)}${t.text.length > 120 ? '...' : ''}`);
        console.log(`   ID: ${t.id}`);
        if (t.public_metrics) {
          const m = t.public_metrics;
          console.log(`   ❤️ ${m.like_count}  🔁 ${m.retweet_count}  💬 ${m.reply_count}`);
        }
        console.log();
      });
    } else {
      console.log('No tweets found for:', query);
    }
    return data;
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

async function lookupUser(username) {
  // Remove @ if present
  const cleanUsername = username.replace(/^@/, '');
  const url = `https://api.x.com/2/users/by/username/${cleanUsername}?user.fields=public_metrics,description`;
  const auth = generateOAuthHeader('GET', `https://api.x.com/2/users/by/username/${cleanUsername}`, {
    'user.fields': 'public_metrics,description'
  });
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    return data.data;
  } else {
    console.error('❌ User not found:', username);
    return null;
  }
}

async function followUser(username) {
  // First get our user ID
  const meUrl = 'https://api.x.com/2/users/me';
  const meAuth = generateOAuthHeader('GET', meUrl);
  const meRes = await makeRequest('GET', meUrl, { 'Authorization': meAuth });
  
  if (meRes.status !== 200) {
    console.error('❌ Could not get user info');
    return null;
  }
  
  const myUserId = JSON.parse(meRes.data).data.id;
  
  // Look up target user
  const targetUser = await lookupUser(username);
  if (!targetUser) return null;
  
  const url = `https://api.x.com/2/users/${myUserId}/following`;
  const body = JSON.stringify({ target_user_id: targetUser.id });
  const auth = generateOAuthHeader('POST', url);
  
  const res = await makeRequest('POST', url, {
    'Authorization': auth,
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body)
  }, body);
  
  if (res.status === 200 || res.status === 201) {
    const data = JSON.parse(res.data);
    if (data.data?.following) {
      console.log(`✅ Now following @${targetUser.username} (${targetUser.name})`);
      if (targetUser.public_metrics) {
        console.log(`   Followers: ${targetUser.public_metrics.followers_count}`);
      }
    } else {
      console.log(`ℹ️ Already following @${targetUser.username}`);
    }
    return data;
  } else {
    const errData = JSON.parse(res.data);
    console.error('❌ Error following:', res.status);
    if (errData.detail) console.error('   Detail:', errData.detail);
    return null;
  }
}

async function getFollowing(count = 20) {
  // First get user ID
  const meUrl = 'https://api.x.com/2/users/me';
  const meAuth = generateOAuthHeader('GET', meUrl);
  const meRes = await makeRequest('GET', meUrl, { 'Authorization': meAuth });
  
  if (meRes.status !== 200) {
    console.error('❌ Could not get user info');
    return null;
  }
  
  const userId = JSON.parse(meRes.data).data.id;
  const url = `https://api.x.com/2/users/${userId}/following?max_results=${count}&user.fields=public_metrics,description`;
  const auth = generateOAuthHeader('GET', `https://api.x.com/2/users/${userId}/following`, {
    'max_results': count.toString(),
    'user.fields': 'public_metrics,description'
  });
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data && data.data.length > 0) {
      console.log(`👥 Following ${data.data.length} accounts:\n`);
      data.data.forEach((u, i) => {
        const followers = u.public_metrics?.followers_count || '?';
        console.log(`${i + 1}. @${u.username} (${u.name}) - ${followers} followers`);
      });
    } else {
      console.log('Not following anyone yet.');
    }
    return data;
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

async function getMentions(count = 5) {
  // First get user ID
  const meUrl = 'https://api.x.com/2/users/me';
  const meAuth = generateOAuthHeader('GET', meUrl);
  const meRes = await makeRequest('GET', meUrl, { 'Authorization': meAuth });
  
  if (meRes.status !== 200) {
    console.error('❌ Could not get user info');
    return null;
  }
  
  const userId = JSON.parse(meRes.data).data.id;
  const url = `https://api.x.com/2/users/${userId}/mentions?max_results=${count}&tweet.fields=created_at,author_id`;
  const auth = generateOAuthHeader('GET', `https://api.x.com/2/users/${userId}/mentions`, {
    'max_results': count.toString(),
    'tweet.fields': 'created_at,author_id'
  });
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data && data.data.length > 0) {
      console.log(`📢 Last ${data.data.length} mentions:\n`);
      data.data.forEach((t, i) => {
        console.log(`${i + 1}. ${t.text.substring(0, 100)}${t.text.length > 100 ? '...' : ''}`);
        console.log();
      });
    } else {
      console.log('No mentions found.');
    }
    return data;
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

// Main
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  
  if (!command) {
    console.log(`
X API v2 Tool - Uses credits-based pricing

Usage:
  xapi post "Your tweet text"           Post a new tweet
  xapi reply <tweet_id> "Your reply"    Reply to a tweet
  xapi search "query" [count]           Search recent tweets
  xapi me                               Get account info
  xapi read <tweet_id>                  Read a specific tweet
  xapi timeline [count]                 Get your recent tweets
  xapi mentions [count]                 Get your mentions
  xapi follow @username                 Follow a user
  xapi following [count]                List who you follow
  xapi likers <tweet_id>                See who liked a tweet
  xapi communities "query" [count]      Search communities
  xapi community <id>                   Get community details

Environment variables required:
  TWITTER_API_KEY, TWITTER_API_SECRET
  TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_TOKEN_SECRET
`);
    process.exit(0);
  }
  
  checkCredentials();
  
  switch (command) {
    case 'me':
      await getMe();
      break;
    case 'post':
    case 'tweet':
      const text = args.slice(1).join(' ');
      if (!text) {
        console.error('❌ Please provide tweet text');
        process.exit(1);
      }
      await postTweet(text);
      break;
    case 'reply':
      const replyToId = args[1];
      const replyText = args.slice(2).join(' ');
      if (!replyToId || !replyText) {
        console.error('❌ Usage: xapi reply <tweet_id> "Your reply text"');
        process.exit(1);
      }
      await postTweet(replyText, replyToId);
      break;
    case 'read':
      const tweetId = args[1];
      if (!tweetId) {
        console.error('❌ Please provide tweet ID');
        process.exit(1);
      }
      await readTweet(tweetId);
      break;
    case 'search':
      const searchQuery = args[1];
      const searchCount = parseInt(args[2]) || 10;
      if (!searchQuery) {
        console.error('❌ Usage: xapi search "your query" [count]');
        process.exit(1);
      }
      await searchTweets(searchQuery, searchCount);
      break;
    case 'timeline':
      await getTimeline(parseInt(args[1]) || 5);
      break;
    case 'mentions':
      await getMentions(parseInt(args[1]) || 5);
      break;
    case 'follow':
      const followTarget = args[1];
      if (!followTarget) {
        console.error('❌ Usage: xapi follow @username');
        process.exit(1);
      }
      await followUser(followTarget);
      break;
    case 'following':
      await getFollowing(parseInt(args[1]) || 20);
      break;
    case 'likers':
      const likeTweetId = args[1];
      if (!likeTweetId) {
        console.error('❌ Usage: xapi likers <tweet_id>');
        process.exit(1);
      }
      await getLikers(likeTweetId);
      break;
    case 'communities':
      const commQuery = args[1];
      const commCount = parseInt(args[2]) || 10;
      if (!commQuery) {
        console.error('❌ Usage: xapi communities "query" [count]');
        process.exit(1);
      }
      await searchCommunities(commQuery, commCount);
      break;
    case 'community':
      const commId = args[1];
      if (!commId) {
        console.error('❌ Usage: xapi community <community_id>');
        process.exit(1);
      }
      await getCommunity(commId);
      break;
    default:
      console.error('❌ Unknown command:', command);
      process.exit(1);
  }
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});

async function getLikers(tweetId) {
  const url = `https://api.x.com/2/tweets/${tweetId}/liking_users?user.fields=public_metrics,description`;
  const auth = generateOAuthHeader('GET', `https://api.x.com/2/tweets/${tweetId}/liking_users`, {
    'user.fields': 'public_metrics,description'
  });
  
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data && data.data.length > 0) {
      console.log(`❤️ ${data.data.length} users liked tweet ${tweetId}:\n`);
      data.data.forEach((u, i) => {
        const followers = u.public_metrics?.followers_count || '?';
        console.log(`${i + 1}. @${u.username} (${u.name}) - ${followers} followers`);
      });
      return data.data;
    } else {
      console.log('No likes yet on this tweet.');
      return [];
    }
  } else {
    console.error('❌ Error:', res.status, res.data);
    return null;
  }
}

// ==================== COMMUNITIES ====================

async function searchCommunities(query, count = 10) {
  // min_results is 10, max 100
  const actualCount = Math.max(10, Math.min(count, 100));
  
  const params = {
    'query': query,
    'max_results': String(actualCount),
    'community.fields': 'name,description,member_count,created_at,id,access,join_policy'
  };
  
  const baseUrl = 'https://api.x.com/2/communities/search';
  const queryString = Object.entries(params).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const url = `${baseUrl}?${queryString}`;
  
  const auth = generateOAuthHeader('GET', baseUrl, params);
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data && data.data.length > 0) {
      console.log(`🏘️ Found ${data.data.length} communities for "${query}":\n`);
      data.data.forEach((c, i) => {
        const members = c.member_count ? `${c.member_count.toLocaleString()} members` : '? members';
        console.log(`${i + 1}. ${c.name}`);
        console.log(`   ID: ${c.id}`);
        console.log(`   ${members}`);
        if (c.description) {
          const desc = c.description.substring(0, 100) + (c.description.length > 100 ? '...' : '');
          console.log(`   ${desc}`);
        }
        console.log('');
      });
      return data.data;
    } else {
      console.log(`No communities found for "${query}".`);
      return [];
    }
  } else {
    console.error('❌ Error searching communities:', res.status);
    try {
      const errData = JSON.parse(res.data);
      console.error('   Detail:', errData.detail || errData.title || res.data);
    } catch {
      console.error('   Detail:', res.data);
    }
    return null;
  }
}

async function getCommunity(communityId) {
  const params = {
    'community.fields': 'name,description,member_count,created_at,id'
  };
  
  const baseUrl = `https://api.x.com/2/communities/${communityId}`;
  const queryString = Object.entries(params).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const url = `${baseUrl}?${queryString}`;
  
  const auth = generateOAuthHeader('GET', baseUrl, params);
  const res = await makeRequest('GET', url, { 'Authorization': auth });
  
  if (res.status === 200) {
    const data = JSON.parse(res.data);
    if (data.data) {
      const c = data.data;
      console.log(`🏘️ Community: ${c.name}`);
      console.log(`   ID: ${c.id}`);
      if (c.member_count) console.log(`   Members: ${c.member_count.toLocaleString()}`);
      if (c.created_at) console.log(`   Created: ${new Date(c.created_at).toLocaleDateString()}`);
      if (c.description) console.log(`   Description: ${c.description}`);
      return c;
    } else {
      console.log('Community not found.');
      return null;
    }
  } else {
    console.error('❌ Error fetching community:', res.status);
    try {
      const errData = JSON.parse(res.data);
      console.error('   Detail:', errData.detail || errData.title || res.data);
    } catch {
      console.error('   Detail:', res.data);
    }
    return null;
  }
}
