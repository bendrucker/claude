-- Thread replies that hand the user a shell block to run, by the cause the reply
-- names and the machine it names. Each one is a step the user did by hand.
-- A reply the tool rejected never reached the user, so it does not count.
WITH asks AS (
  SELECT u.day, u.session, u.input ->> 'text' AS text
  FROM tool_uses u LEFT JOIN tool_results r USING (session, id)
  WHERE u.tool = 'mcp__hearthbot__post_message'
    AND NOT coalesce(r.is_error, false)
    AND regexp_matches(u.input ->> 'text', '(^|\n)```(sh|bash|zsh|shell|console)?\n')
)
SELECT day,
  CASE
    WHEN regexp_matches(text, '(?i)classifier|auto[- ]mode') THEN 'automode'
    WHEN regexp_matches(text, '(?i)sandbox') THEN 'sandbox'
    WHEN regexp_matches(text, '(?i)device list|isn.t linked|folder bridge|offline|can.t reach') THEN 'reach'
    WHEN regexp_matches(text, '(?i)token|credential|login|keychain|my access|permission') THEN 'access'
    ELSE 'other'
  END AS cause,
  CASE
    WHEN regexp_matches(text, '(?i)macbook|laptop') THEN 'laptop'
    WHEN regexp_matches(text, '(?i)studio|\bmac\b') THEN 'studio'
    ELSE 'unknown'
  END AS machine,
  count(*) AS touches, count(DISTINCT session) AS sessions
FROM asks GROUP BY ALL ORDER BY day, touches DESC;
