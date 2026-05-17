// apps/xdeck/api.js
export class ApiAuthError extends Error {}
export class ApiNotFoundError extends Error {}
export class ApiError extends Error {}
export class NetworkError extends Error {}

export function normalizeTweet(raw) {
  const a = raw.author || {};
  return {
    id:             String(raw.tweet_id),
    text:           raw.text,
    timestamp:      raw.created_at,
    authorName:     a.name,
    authorHandle:   a.screen_name,
    // Best-effort: twitter-api45 returns `avatar`; fall back to alternates if a
    // different host shape comes through.
    authorAvatar:   a.avatar || a.image || a.profile_image_url || null,
    authorVerified: !!(a.blue_verified || a.verified),
    replies:        raw.replies   ?? 0,
    retweets:       raw.retweets  ?? 0,
    likes:          raw.favorites ?? 0,
  };
}

export async function fetchTimeline(handle, settings) {
  const url = `https://${settings.rapidApiHost}/timeline.php?screenname=${encodeURIComponent(handle)}`;
  let res;
  try {
    res = await vessel.http.fetch(url, {
      headers: {
        'X-RapidAPI-Key':  settings.rapidApiKey,
        'X-RapidAPI-Host': settings.rapidApiHost
      }
    });
  } catch (err) {
    throw new NetworkError(err.message);
  }

  if (res.status === 401 || res.status === 403) throw new ApiAuthError(`HTTP ${res.status}`);
  if (res.status === 404)                        throw new ApiNotFoundError(`@${handle} not found`);
  if (res.status < 200 || res.status >= 300)     throw new ApiError(`HTTP ${res.status}`);

  const data = JSON.parse(res.body);
  const tweets = Array.isArray(data) ? data : (data.timeline ?? []);
  return tweets.map(normalizeTweet);
}
