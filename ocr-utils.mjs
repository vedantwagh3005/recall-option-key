export function parseAnswerKey(raw) {
  const pattern = /(?:^|[\s,;|])(?:QUESTION\s*|Q\s*)?(\d{1,4})\s*[.):|,-]?\s*\(?\s*([A-D])\s*\)?(?=$|[\s,;|])/gi;
  const pairsByNumber = new Map();
  for (const line of raw.toUpperCase().split(/\r?\n/)) {
    let match;
    while ((match = pattern.exec(line)) !== null) {
      const number = Number(match[1]);
      if (number > 0 && !pairsByNumber.has(number)) {
        pairsByNumber.set(number, { number: String(number), option: match[2] });
      }
    }
    pattern.lastIndex = 0;
  }
  return [...pairsByNumber.values()].sort((a, b) => Number(a.number) - Number(b.number));
}

export function conflictingAnswerNumbers(raw) {
  const pattern = /(?:^|[\s,;|])(?:QUESTION\s*|Q\s*)?(\d{1,4})\s*[.):|,-]?\s*\(?\s*([A-D])\s*\)?(?=$|[\s,;|])/gi;
  const optionsByNumber = new Map();
  for (const line of raw.toUpperCase().split(/\r?\n/)) {
    let match;
    while ((match = pattern.exec(line)) !== null) {
      const number = String(Number(match[1]));
      if (number === "0") continue;
      if (!optionsByNumber.has(number)) optionsByNumber.set(number, new Set());
      optionsByNumber.get(number).add(match[2]);
    }
    pattern.lastIndex = 0;
  }
  return [...optionsByNumber]
    .filter(([, options]) => options.size > 1)
    .map(([number]) => number)
    .sort((a, b) => Number(a) - Number(b));
}

export function parseOcrAnswerKey(raw) {
  const normalized = raw.toUpperCase()
    .split(/\r?\n/)
    .map((line) => line.replace(
      /^(\s*)[IL|](?=\s*[.):|,-]?\s*\(?\s*[A-D35]\s*\)?(?:\s|$))/,
      "$11",
    ))
    .join("\n")
    .replace(
      /(\d{1,4}\s*[.):|,-]?\s*\(\s*)[35](?=\s*\))/g,
      "$1B",
    );
  const pairsByNumber = new Map(parseAnswerKey(normalized).map((pair) => [pair.number, pair]));
  const lines = normalized.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const numberPattern = /^(?:QUESTION\s*|Q\s*)?(\d{1,4})\s*[.):|,-]?\s*$/i;
  const optionPattern = /^\(?\s*([A-D])\s*\)?$/i;
  for (let index = 0; index < lines.length - 1; index += 1) {
    const numberMatch = numberPattern.exec(lines[index]);
    const optionMatch = optionPattern.exec(lines[index + 1]);
    if (numberMatch && optionMatch && Number(numberMatch[1]) > 0) {
      const number = String(Number(numberMatch[1]));
      if (!pairsByNumber.has(number)) {
        pairsByNumber.set(number, { number, option: optionMatch[1].toUpperCase() });
      }
    }
  }
  return [...pairsByNumber.values()].sort((a, b) => Number(a.number) - Number(b.number));
}

export function mergeAnswerCandidates(candidates) {
  const votesByNumber = new Map();
  for (const candidate of candidates) {
    for (const pair of candidate.pairs) {
      if (!votesByNumber.has(pair.number)) votesByNumber.set(pair.number, []);
      votesByNumber.get(pair.number).push({ ...pair, ...candidate });
    }
  }
  return [...votesByNumber.values()]
    .map((votes) => {
      const primaryVotes = votes.filter((vote) => !vote.fallback);
      const consideredVotes = primaryVotes.length ? primaryVotes : votes;
      const optionCounts = new Map();
      for (const vote of consideredVotes) {
        optionCounts.set(vote.option, (optionCounts.get(vote.option) || 0) + 1);
      }
      const maxVotes = Math.max(...optionCounts.values());
      const winningOptions = new Set([...optionCounts]
        .filter(([, count]) => count === maxVotes)
        .map(([option]) => option));
      const winner = consideredVotes
        .filter((vote) => winningOptions.has(vote.option))
        .sort((a, b) => b.priority - a.priority || b.confidence - a.confidence)[0];
      return { number: winner.number, option: winner.option };
    })
    .sort((a, b) => Number(a.number) - Number(b.number));
}

export function uncertainAnswerNumbers(candidates) {
  const votesByNumber = new Map();
  for (const candidate of candidates) {
    for (const pair of candidate.pairs) {
      if (!votesByNumber.has(pair.number)) votesByNumber.set(pair.number, []);
      votesByNumber.get(pair.number).push({ ...pair, ...candidate });
    }
  }
  return [...votesByNumber]
    .filter(([, votes]) => {
      const primaryVotes = votes.filter((vote) => !vote.fallback);
      const consideredVotes = primaryVotes.length ? primaryVotes : votes;
      const optionCounts = new Map();
      for (const vote of consideredVotes) {
        optionCounts.set(vote.option, (optionCounts.get(vote.option) || 0) + 1);
      }
      const maxVotes = Math.max(...optionCounts.values());
      return [...optionCounts.values()].filter((count) => count === maxVotes).length > 1;
    })
    .map(([number]) => number)
    .sort((a, b) => Number(a) - Number(b));
}

export function missingQuestionNumbers(pairs) {
  const numbers = [...new Set(pairs
    .map((pair) => Number(pair.number))
    .filter((number) => Number.isInteger(number) && number > 0))]
    .sort((a, b) => a - b);
  if (!numbers.length) return [];
  const found = new Set(numbers);
  const missing = [];
  for (let number = 1; number < numbers[numbers.length - 1]; number += 1) {
    if (!found.has(number)) missing.push(String(number));
  }
  return missing;
}

export function formatAnswerKey(pairs) {
  return pairs.map(({ number, option }) => `${number}. ${option}`).join("\n");
}
