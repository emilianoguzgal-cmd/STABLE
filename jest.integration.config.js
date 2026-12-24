// Pruebas de integración contra Supabase local: entorno Node puro (sin mocks de React Native).
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.integration.test.ts'],
  transform: {
    '\\.[jt]sx?$': [
      'babel-jest',
      {
        presets: [require('path').resolve('node_modules/expo/node_modules/babel-preset-expo')],
      },
    ],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(@supabase|date-fns|date-fns-tz|@react-native-async-storage)/)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Módulos nativos: en Node se usan equivalentes
    '^@react-native-async-storage/async-storage$':
      '<rootDir>/node_modules/@react-native-async-storage/async-storage/jest/async-storage-mock.js',
    '^expo-crypto$': '<rootDir>/test/expo-crypto-node.js',
  },
};
