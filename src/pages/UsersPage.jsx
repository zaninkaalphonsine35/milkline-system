import CrudTablePage from './CrudTablePage.jsx'

const resource = {
  title: 'User accounts',
  path: '/api/admin/users',
  protectAdmin: true,
  fields: [
    { name: 'name', label: 'Full name', required: true },
    { name: 'email', label: 'Email address', type: 'email', required: true },
    { name: 'password', label: 'Password', type: 'password', requiredOnCreate: true },
    { name: 'phone', label: 'Phone number', requiredOnCreate: true },
    { name: 'address', label: 'Address', requiredOnCreate: true },
    { name: 'registrationDate', label: 'Registration date', type: 'date', requiredOnCreate: true },
  ],
  columns: [
    ['id', 'ID'], ['name', 'NAME'], ['email', 'EMAIL'], ['role', 'ROLE'],
    ['phone', 'PHONE'], ['address', 'ADDRESS'], ['createdAt', 'CREATED'],
  ],
}

function UsersPage(props) {
  return <CrudTablePage {...props} resource={resource} />
}

export default UsersPage
