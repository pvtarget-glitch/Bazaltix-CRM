'use strict'
sessionStorage.setItem('hub_access', document.querySelector('meta[name=session]').content)
location.replace('/orders')
