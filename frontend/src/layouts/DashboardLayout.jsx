import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Navbar from '../components/Navbar'

export default function DashboardLayout() {
  return (
    <div className="min-h-screen bg-[#f8f8f4]">
      <Sidebar />

      <div className="md:ml-64 min-h-screen">
        <Navbar />

        <main className="mx-auto max-w-[1440px] p-4 sm:p-8 lg:p-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
