import { SessionStore } from './session.store';

describe('SessionStore', () => {
  let store: SessionStore;

  beforeEach(() => {
    store = SessionStore.open(':memory:');
  });

  afterEach(() => {
    store.close();
  });

  it('persiste e lista histórico em ordem cronológica', () => {
    store.append('42', 'user', 'oi');
    store.append('42', 'assistant', 'olá');

    const history = store.listRecent('42', 10);

    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({ role: 'user', content: 'oi' });
    expect(history[1]).toMatchObject({ role: 'assistant', content: 'olá' });
    expect(history[0].createdAt).toBeTruthy();
  });

  it('isola chats diferentes', () => {
    store.append('1', 'user', 'chat A');
    store.append('2', 'user', 'chat B');

    expect(store.listRecent('1', 10).map((m) => m.content)).toEqual(['chat A']);
    expect(store.listRecent('2', 10).map((m) => m.content)).toEqual(['chat B']);
  });

  it('respeita o limite da janela na listagem', () => {
    store.append('9', 'user', 'm1');
    store.append('9', 'assistant', 'm2');
    store.append('9', 'user', 'm3');

    const history = store.listRecent('9', 2);
    expect(history.map((m) => m.content)).toEqual(['m2', 'm3']);
  });

  it('clear remove só o chat pedido', () => {
    store.append('1', 'user', 'a');
    store.append('2', 'user', 'b');
    store.clear('1');

    expect(store.listRecent('1', 10)).toEqual([]);
    expect(store.count('2')).toBe(1);
  });

  it('prune mantém apenas as N mensagens mais recentes', () => {
    store.append('7', 'user', '1');
    store.append('7', 'assistant', '2');
    store.append('7', 'user', '3');
    store.append('7', 'assistant', '4');

    store.prune('7', 2);

    expect(store.count('7')).toBe(2);
    expect(store.listRecent('7', 10).map((m) => m.content)).toEqual(['3', '4']);
  });

  it('ping confirma que o DB responde', () => {
    expect(store.ping()).toBe(true);
  });
});
