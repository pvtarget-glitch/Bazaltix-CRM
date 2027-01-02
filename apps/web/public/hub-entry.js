'use strict'
sessionStorage.setItem('hub_access', document.querySelector('meta[name=session]').content)
const order = /^#order=([a-f0-9-]{36})$/.exec(location.hash)
location.replace('/orders' + (order || location.hash === '#new-order' ? location.hash : ''))
