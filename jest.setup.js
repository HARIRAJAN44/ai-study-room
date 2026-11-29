/* eslint-env jest */
const mockMemStore = new Map();

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn((k, v) => {
    mockMemStore.set(k, v);
    return Promise.resolve();
  }),
  getItem: jest.fn((k) => Promise.resolve(mockMemStore.get(k) ?? null)),
  removeItem: jest.fn((k) => {
    mockMemStore.delete(k);
    return Promise.resolve();
  }),
  clear: jest.fn(() => {
    mockMemStore.clear();
    return Promise.resolve();
  }),
}));

jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
  getString: jest.fn(() => Promise.resolve('')),
}));
