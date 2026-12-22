// Centralized state management for application control flow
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
