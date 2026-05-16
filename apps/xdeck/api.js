export class ApiAuthError extends Error {}
export class ApiNotFoundError extends Error {}
export class ApiError extends Error {}
export class NetworkError extends Error {}

export function normalizeTweet(raw) {
  return {
    id:           String(raw.tweet_id),
    text:         raw.text,
    timestamp:    raw.created_at,
    authorName:   raw.author.name,
    authorHandle: raw.author.screen_name,
    replies:      raw.replies   ?? 0,
    retweets:     raw.retweets  ?? 0,
    likes:        raw.favorites ?? 0
  };
}

export async function fetchTimeline(handle, settings) {
  const url = `https://${settings.rapidApiHost}/timeline.php?screenname=${encodeURIComponent(handle)}`;
  let res;
  try {
    res = await fetch(url, {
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
  if (!res.ok)                                   throw new ApiError(`HTTP ${res.status}`);

  const data = await res.json();
  const tweets = Array.isArray(data) ? data : (data.timeline ?? []);
  return tweets.map(normalizeTweet);
}
