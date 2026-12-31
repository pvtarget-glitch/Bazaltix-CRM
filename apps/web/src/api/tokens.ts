// An empty tab marker prevents falling back to another account after Hub logout.
export const hubTab = () => sessionStorage.getItem('hub_access') !== null
export const accessToken = () => sessionStorage.getItem('hub_access') ?? localStorage.getItem('access_token')
export function endHubSession() {
  sessionStorage.setItem('hub_access', '')
  window.location.replace('/login')
}
