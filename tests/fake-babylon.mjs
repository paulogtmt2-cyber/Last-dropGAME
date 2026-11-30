// Dublê do Babylon.js para teste de fumaça em Node: qualquer API retorna um objeto "aceita tudo".
// Valida que NOSSO código executa sem ReferenceError/TypeError em variáveis próprias. NÃO valida uso correto da API real.
export function fake(path = 'B') {
  const store = {};
  const target = function () {};
  return new Proxy(target, {
    get(_, p) {
      if (p === 'then') return undefined;
      if (p === Symbol.toPrimitive) return () => 0;
      if (typeof p === 'symbol') return undefined;
      if (!(p in store)) store[p] = fake(path + '.' + p);
      return store[p];
    },
    set(_, p, v) { store[p] = v; return true; },
    apply() { return fake(path + '()'); },
    construct() { return fake('new ' + path); },
  });
}
