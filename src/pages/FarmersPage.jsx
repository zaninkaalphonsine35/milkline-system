import CrudTablePage from './CrudTablePage.jsx'

const resource = {
  title: 'Farmer records',
  path: '/api/admin/farmers',
  accountPath: (farmerId) => `/api/admin/farmers/${farmerId}/account`,
  fields: [
    { name: 'name', label: 'Full name', required: true },
    { name: 'phone', label: 'Phone number', required: true },
    { name: 'address', label: 'Address', required: true },
    { name: 'registrationDate', label: 'Registration date', type: 'date', required: true },
  ],
  columns: [
    ['id', 'ID'], ['name', 'NAME'], ['phone', 'PHONE'], ['address', 'ADDRESS'],
    ['registrationDate', 'REGISTERED'], ['email', 'LINKED ACCOUNT'],
  ],
}

function FarmersPage(props) {
  return <CrudTablePage {...props} resource={resource} />
}

export default FarmersPage
