import React, { useEffect } from 'react'
import Navbar from './Components/Navbar'
import Homepage from './Pages/Homepage'
import Footer from './Components/Footer'
import { Route, Routes, Navigate } from 'react-router-dom'
import Moviepage from './Pages/Moviepage'
import SignIn from './Pages/SignIn'
import SignUp from './Pages/SignUp'
import Search from './Pages/Search'
import MyList from './Pages/MyList'
import ProfileSelection from './Pages/ProfileSelection'
import useAuthStore from './store/authstore'
import ProtectedRoute from './Components/ProtectedRoute'
import AiRecommendation from './Pages/AiRecommendation'
import FAQ from './Pages/FAQ'
import HelpCenter from './Pages/HelpCenter'
import Privacy from './Pages/Privacy'
import TermsOfUse from './Pages/TermsOfUse'
import ContactUs from './Pages/ContactUs'
import ContactMessages from './Pages/ContactMessages'
import SpeedTest from './Pages/SpeedTest'
import { Toaster } from 'react-hot-toast'

const App = () => {
  const { checkAuth, user } = useAuthStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <div >
      <Toaster position="top-center" reverseOrder={false} />
      <Navbar />
      <Routes>
        <Route path={'/'} element={<ProtectedRoute><Homepage /></ProtectedRoute>} />
        <Route path={'/:type/:id'} element={<ProtectedRoute><Moviepage /></ProtectedRoute>} />
        <Route path={'/movies'} element={<ProtectedRoute><Homepage /></ProtectedRoute>} />
        <Route path={'/tvshows'} element={<ProtectedRoute><Homepage type="tv" /></ProtectedRoute>} />
        <Route path={'/new-popular'} element={<ProtectedRoute><Homepage type="popular" /></ProtectedRoute>} />
        <Route path={'/search'} element={<ProtectedRoute><Search /></ProtectedRoute>} />
        <Route path={'/mylist'} element={<ProtectedRoute><MyList /></ProtectedRoute>} />
        <Route path={'/profiles'} element={<ProtectedRoute><ProfileSelection /></ProtectedRoute>} />
        <Route path={"/signin"} element={!user ? <SignIn /> : <Navigate to="/profiles" />} />
        <Route path={"/signup"} element={!user ? <SignUp /> : <Navigate to="/profiles" />} />
        <Route path={"/Ai-Recommendation"} element={<ProtectedRoute><AiRecommendation /></ProtectedRoute>} />
        <Route path={"/faq"} element={<FAQ />} />
        <Route path={"/help"} element={<HelpCenter />} />
        <Route path={"/privacy"} element={<Privacy />} />
        <Route path={"/terms"} element={<TermsOfUse />} />
        <Route path={"/contact"} element={<ContactUs />} />
       <Route
    path="/admin/contacts"
    element={
        <ProtectedRoute requiredRole="admin">
            <ContactMessages />
        </ProtectedRoute>
    }
/>
        <Route path={"/speedtest"} element={<SpeedTest />} />
      </Routes>
      <Footer />
    </div>
  )
}

export default App