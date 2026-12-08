// Runs once before Jest starts its workers, so they inherit it. Setting TZ inside a
// test file is too late on Linux (CI): the clock zone is already fixed by then.
module.exports = () => {
  process.env.TZ = 'Asia/Bahrain'; // tests use Bahrain local time, as the app does on a phone there
};
