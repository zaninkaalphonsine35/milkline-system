import CrudTablePage from './CrudTablePage.jsx'

const resource = {
  title: 'Administrator audit log',
  path: '/api/admin/audit-logs',
  readOnly: true,
  columns: [
    ['createdAt', 'DATE'], ['actorName', 'ADMINISTRATOR'], ['action', 'ACTION'],
    ['tableName', 'TABLE'], ['recordId', 'RECORD ID'], ['oldValues', 'PREVIOUS VALUES'], ['newValues', 'NEW VALUES'],
  ],
}

function AuditLogsPage(props) {
  return <CrudTablePage {...props} resource={resource} />
}

export default AuditLogsPage
