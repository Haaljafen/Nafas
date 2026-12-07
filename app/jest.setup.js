// Fixed time zone so clock times in tests don't depend on the machine (the app shows the phone's local time).
process.env.TZ = 'Asia/Bahrain';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
