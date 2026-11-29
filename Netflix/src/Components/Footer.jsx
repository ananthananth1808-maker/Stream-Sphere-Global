import React from 'react'
import { Link } from 'react-router-dom'

const Footer = () => {
  return (
    <div className='text-[#737373] bg-[#0A0A0A] pt-20 pb-16 border-t border-white/5'>
      <div className='pb-16'>
        <p className="text-center text-sm font-medium text-gray-400">developed with</p>
        <p className="text-center text-xl font-bold text-white mt-1">Stream Sphere</p>
      </div>
      
      <p className="text-center text-sm font-medium text-gray-400 mb-8">Contact Us</p>

      <div className='grid grid-cols-1 sm:grid-cols-2 text-sm px-8 md:px-20 max-w-6xl mx-auto gap-8'>
        <ul className='flex flex-col space-y-3.5'>
          <li>
            <Link to="/faq" className="hover:text-white hover:underline transition-all">FAQ</Link>
          </li>
          <li>
            <Link to="/privacy" className="hover:text-white hover:underline transition-all">Privacy</Link>
          </li>
          <li>
            <Link to="/help" className="hover:text-white hover:underline transition-all">Help Center</Link>
          </li>
        </ul>
        
        <ul className='flex flex-col space-y-3.5'>
          <li>
            <Link to="/terms" className="hover:text-white hover:underline transition-all">Terms Of Use</Link>
          </li>
          <li>
            <Link to="/contact" className="hover:text-white hover:underline transition-all">Contact Us</Link>
          </li>
          <li>
            <Link to="/speedtest" className="hover:text-white hover:underline transition-all">Speed Test</Link>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default Footer;