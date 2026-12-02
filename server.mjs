import { createServer } from 'node:http'
import reservations from './api/reservations.mjs'

const port = Number(process.env.API_PORT || 4318)
createServer(reservations).listen(port, '127.0.0.1', () => console.log('Reservation API on port ' + port))
