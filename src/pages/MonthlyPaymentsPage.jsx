import CrudTablePage from './CrudTablePage.jsx'

const resource = {
  title: 'Monthly payments',
  path: '/api/admin/payments',
  fields: [
    { name: 'farmerId', label: 'Farmer', type: 'farmer', required: true, hideWhenEditing: true },
    { name: 'paymentMonth', label: 'Payment month', type: 'month', required: true, hideWhenEditing: true },
    { name: 'status', label: 'Status', type: 'status', required: true },
  ],
  columns: [
    ['id', 'ID'], ['farmerName', 'FARMER'], ['paymentMonth', 'MONTH'], ['liters', 'LITERS'],
    ['amount', 'AMOUNT'], ['status', 'STATUS'], ['paidAt', 'PAID AT'], ['paidByName', 'PAID BY'],
  ],
  note: 'Payment totals are calculated from collection records and cannot be manually changed.',
  preparePayload(values) {
    values.farmerId = Number(values.farmerId)
  },
  editValues(values, record) {
    values.paymentMonth = String(record.paymentMonth).slice(0, 7)
  },
}

function MonthlyPaymentsPage(props) {
  return <CrudTablePage {...props} resource={resource} />
}

export default MonthlyPaymentsPage
