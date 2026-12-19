import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Navbar from '../components/Navbar'

export default function DashboardLayout() {
  return (
    <div className="min-h-screen bg-[#f8f8f4]">
      <Sidebar />

      <div className="lg:ml-60 min-h-screen">
        <Navbar />

        <main className="mx-auto max-w-[1440px] px-3 py-5 sm:p-6 xl:p-9">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
