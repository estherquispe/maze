// High-score storage. For now it uses localStorage.
// In the AWS phase this module is the only place that changes: submit/top will
// call the API Gateway -> Lambda -> DynamoDB endpoints with the Cognito token.
window.Scores = (() => {
  const KEY = 'glowmaze.scores.v1';
  const MAX = 10;

  function read() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }

  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
  }

  return {
    top() { return read(); },
    best() { const l = read(); return l.length ? l[0].score : 0; },
    submit({ name, score, level }) {
      if (!score) return read();
      const list = read();
      list.push({ name, score, level, at: new Date().toISOString() });
      list.sort((a, b) => b.score - a.score);
      const top = list.slice(0, MAX);
      write(top);
      return top;
    },
  };
})();
