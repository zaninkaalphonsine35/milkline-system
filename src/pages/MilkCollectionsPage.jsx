import CrudTablePage from './CrudTablePage.jsx'

const resource = {
  title: 'Milk collections',
  path: '/api/admin/collections',
  createPath: '/api/collections',
  fields: [
    { name: 'farmerId', label: 'Farmer', type: 'farmer', required: true },
    { name: 'deliveryDate', label: 'Delivery date', type: 'date', required: true },
    { name: 'liters', label: 'Liters delivered', type: 'number', min: '0.1', step: '0.1', required: true },
    { name: 'marketLiters', label: 'Liters reaching market', type: 'number', min: '0', step: '0.1', required: true },
  ],
  columns: [
    ['id', 'ID'], ['farmerName', 'FARMER'], ['collectedAt', 'DATE'], ['liters', 'LITERS'],
    ['marketLiters', 'MARKET LITERS'], ['pricePerLiter', 'RATE'], ['payment', 'PAYMENT'], ['createdByName', 'RECORDED BY'],
  ],
  preparePayload(values) {
    values.farmerId = Number(values.farmerId)
    values.liters = Number(values.liters)
    values.marketLiters = Number(values.marketLiters)
  },
  editValues(values, record) {
    values.deliveryDate = String(record.collectedAt).slice(0, 10)
  },
}

function MilkCollectionsPage(props) {
  return <CrudTablePage {...props} resource={resource} />
}

export default MilkCollectionsPage
