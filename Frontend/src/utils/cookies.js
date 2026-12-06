export function setCookie(name, value, maxAgeSeconds = 60 * 60 * 24 * 7) {
  if (typeof document === 'undefined') return;
  const encoded = encodeURIComponent(value);
  document.cookie = `${name}=${encoded}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
}

export function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const target = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(target)) {
      try {
        return decodeURIComponent(trimmed.slice(target.length));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function deleteCookie(name) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
}

export function saveExamDraftCookie(attemptId, draftMap) {
  try {
    const serialized = JSON.stringify(draftMap);
    // Keep safely below 4KB cookie limit
    if (serialized.length < 3600) {
      setCookie(`porsino_draft_${attemptId}`, serialized, 60 * 60 * 6);
    }
  } catch {
    // ignore serialization issues
  }
}

export function loadExamDraftCookie(attemptId) {
  const raw = getCookie(`porsino_draft_${attemptId}`);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function clearExamDraftCookie(attemptId) {
  deleteCookie(`porsino_draft_${attemptId}`);
}
