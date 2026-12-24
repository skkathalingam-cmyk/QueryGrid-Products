// The window may only close once the user has confirmed "Exit Setup?" (or configuration has finished).
let allowWindowClose = false;

function setAllowWindowClose(value) {
  allowWindowClose = value;
}

function isWindowCloseAllowed() {
  return allowWindowClose;
}

module.exports = {
  setAllowWindowClose,
  isWindowCloseAllowed,
};
