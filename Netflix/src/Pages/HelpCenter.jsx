import React, { useState } from 'react';
import toast from 'react-hot-toast';

const HelpCenter = () => {
  const [expandedItem, setExpandedItem] = useState(null);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [emailData, setEmailData] = useState({ name: '', email: '', subject: '', message: '' });

  const helpTopics = {
    gettingStarted: [
      { title: 'How to create an account', content: 'Visit our website and click "Sign Up". Fill in your email, create a password, and choose your subscription plan. You\'ll receive a confirmation email to activate your account.' },
      { title: 'Setting up your profile', content: 'After signing in, go to Settings > Profiles. Click "Add Profile" and customize your profile name, avatar, and content restrictions if needed.' },
      { title: 'Choosing your plan', content: 'We offer multiple subscription plans: Basic, Standard, and Premium. Each plan comes with different video quality and simultaneous streaming options. You can change your plan anytime in Account Settings.' },
      { title: 'Payment methods', content: 'We accept credit/debit cards, digital wallets, and subscription gift cards. Add or update payment methods in Account > Billing Settings.' }
    ],
    accountBilling: [
      { title: 'Update payment method', content: 'Go to Account Settings > Billing. Click "Update Payment Method" and enter your new payment details. Your changes take effect immediately.' },
      { title: 'Change your plan', content: 'Visit Account > Plan Settings and select your desired plan. Changes take effect at the beginning of your next billing cycle.' },
      { title: 'Cancel membership', content: 'To cancel, go to Account Settings > Cancel Membership and confirm your cancellation. Your access will continue until the end of your billing period.' },
      { title: 'Billing questions', content: 'For detailed billing information, visit Account > Billing History. You can view invoices, payment history, and download receipts from there.' }
    ],
    watching: [
      { title: 'Supported devices', content: 'Stream-Sphere works on phones, tablets, smart TVs, computers, and streaming devices. Download the app from your device\'s app store or stream through your web browser.' },
      { title: 'Video quality issues', content: 'If experiencing buffering or low quality: 1) Check your internet speed (minimum 5 Mbps for HD). 2) Restart the app. 3) Lower stream quality in Settings. 4) Close other apps using bandwidth.' },
      { title: 'Audio & subtitles', content: 'During playback, click the audio/subtitles icon to select your preferred language and subtitle options. Your preferences are saved for future viewing.' },
      { title: 'Download content', content: 'Select a title and click the download icon. Downloaded content is available for 30 days (or until expiration date shown). Manage downloads in your Downloads section.' }
    ]
  };

  const handleChatSubmit = (e) => {
    e.preventDefault();
    if (!chatMessage.trim()) {
      toast.error('Please enter a message');
      return;
    }
    
    toast.success('Your message has been sent. An agent will respond shortly.');
    setChatMessage('');
    setShowChatModal(false);
  };

  const handleEmailSubmit = (e) => {
    e.preventDefault();
    if (!emailData.name || !emailData.email || !emailData.subject || !emailData.message) {
      toast.error('Please fill in all fields');
      return;
    }
    
    // Here you would normally send the email
    toast.success('Your email has been sent. We\'ll respond within 24 hours.');
    setEmailData({ name: '', email: '', subject: '', message: '' });
    setShowEmailModal(false);
  };

  const HelpCategory = ({ title, items, category }) => (
    <div className='bg-[#1a1a1a] p-8 rounded-lg hover:bg-[#2d2d2d] transition-colors'>
      <h3 className='text-2xl font-bold mb-4'>{title}</h3>
      <ul className='space-y-3'>
        {items.map((item, index) => (
          <li key={index}>
            <button
              onClick={() => setExpandedItem(expandedItem === `${category}-${index}` ? null : `${category}-${index}`)}
              className='hover:text-red-500 cursor-pointer text-gray-300 hover:text-white transition-colors w-full text-left'
            >
              • {item.title}
            </button>
            {expandedItem === `${category}-${index}` && (
              <div className='mt-2 p-3 bg-[#0a0a0a] rounded border-l-2 border-red-600 text-gray-300 text-sm'>
                {item.content}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-6xl mx-auto px-4 py-20'>
        <h1 className='text-4xl md:text-5xl font-bold text-center mb-4'>
          Help Center
        </h1>
        <p className='text-center text-gray-400 mb-12'>
          How can we help you today? Click on any topic to learn more.
        </p>

        <div className='grid md:grid-cols-3 gap-8 mb-16'>
          <HelpCategory 
            title="Getting Started" 
            items={helpTopics.gettingStarted}
            category="gettingStarted"
          />
          <HelpCategory 
            title="Account & Billing" 
            items={helpTopics.accountBilling}
            category="accountBilling"
          />
          <HelpCategory 
            title="Watching" 
            items={helpTopics.watching}
            category="watching"
          />
        </div>

        {/* Contact Support Section */}
        <div className='bg-[#1a1a1a] p-8 rounded-lg mb-8'>
          <h2 className='text-3xl font-bold mb-6 text-center'>Contact Support</h2>
          <div className='grid md:grid-cols-2 gap-8'>
            {/* Live Chat */}
            <div className='text-center'>
              <div className='flex justify-center mb-4'>
                <div className='w-12 h-12 bg-red-600 rounded-full flex items-center justify-center text-xl'>
                  💬
                </div>
              </div>
              <h3 className='text-xl font-semibold mb-2'>Live Chat</h3>
              <p className='text-gray-400 mb-4'>Available 24/7 for instant help</p>
              <button 
                onClick={() => setShowChatModal(true)}
                className='bg-red-600 hover:bg-red-700 px-6 py-2 rounded transition-colors font-semibold'
              >
                Start Chat
              </button>
            </div>

            {/* Email Support */}
            <div className='text-center'>
              <div className='flex justify-center mb-4'>
                <div className='w-12 h-12 bg-red-600 rounded-full flex items-center justify-center text-xl'>
                  📧
                </div>
              </div>
              <h3 className='text-xl font-semibold mb-2'>Email Support</h3>
              <p className='text-gray-400 mb-4'>We'll respond within 24 hours</p>
              <button 
                onClick={() => setShowEmailModal(true)}
                className='bg-red-600 hover:bg-red-700 px-6 py-2 rounded transition-colors font-semibold'
              >
                Send Email
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Chat Modal */}
      {showChatModal && (
        <div className='fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4'>
          <div className='bg-[#1a1a1a] p-6 rounded-lg max-w-md w-full'>
            <div className='flex justify-between items-center mb-4'>
              <h3 className='text-xl font-bold'>Live Chat Support</h3>
              <button 
                onClick={() => setShowChatModal(false)}
                className='text-gray-400 hover:text-white text-2xl'
              >
                ×
              </button>
            </div>
            <form onSubmit={handleChatSubmit}>
              <textarea
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder='Describe your issue...'
                className='w-full p-3 bg-[#0a0a0a] text-white border border-gray-600 rounded mb-4 focus:outline-none focus:border-red-600'
                rows='5'
              />
              <div className='flex gap-3'>
                <button 
                  type='button'
                  onClick={() => setShowChatModal(false)}
                  className='flex-1 bg-gray-700 hover:bg-gray-600 py-2 rounded transition-colors'
                >
                  Cancel
                </button>
                <button 
                  type='submit'
                  className='flex-1 bg-red-600 hover:bg-red-700 py-2 rounded transition-colors font-semibold'
                >
                  Start Chat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Modal */}
      {showEmailModal && (
        <div className='fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4'>
          <div className='bg-[#1a1a1a] p-6 rounded-lg max-w-md w-full'>
            <div className='flex justify-between items-center mb-4'>
              <h3 className='text-xl font-bold'>Send Email</h3>
              <button 
                onClick={() => setShowEmailModal(false)}
                className='text-gray-400 hover:text-white text-2xl'
              >
                ×
              </button>
            </div>
            <form onSubmit={handleEmailSubmit}>
              <input
                type='text'
                value={emailData.name}
                onChange={(e) => setEmailData({ ...emailData, name: e.target.value })}
                placeholder='Your Name'
                className='w-full p-3 bg-[#0a0a0a] text-white border border-gray-600 rounded mb-3 focus:outline-none focus:border-red-600'
              />
              <input
                type='email'
                value={emailData.email}
                onChange={(e) => setEmailData({ ...emailData, email: e.target.value })}
                placeholder='Your Email'
                className='w-full p-3 bg-[#0a0a0a] text-white border border-gray-600 rounded mb-3 focus:outline-none focus:border-red-600'
              />
              <input
                type='text'
                value={emailData.subject}
                onChange={(e) => setEmailData({ ...emailData, subject: e.target.value })}
                placeholder='Subject'
                className='w-full p-3 bg-[#0a0a0a] text-white border border-gray-600 rounded mb-3 focus:outline-none focus:border-red-600'
              />
              <textarea
                value={emailData.message}
                onChange={(e) => setEmailData({ ...emailData, message: e.target.value })}
                placeholder='Your Message'
                className='w-full p-3 bg-[#0a0a0a] text-white border border-gray-600 rounded mb-4 focus:outline-none focus:border-red-600'
                rows='5'
              />
              <div className='flex gap-3'>
                <button 
                  type='button'
                  onClick={() => setShowEmailModal(false)}
                  className='flex-1 bg-gray-700 hover:bg-gray-600 py-2 rounded transition-colors'
                >
                  Cancel
                </button>
                <button 
                  type='submit'
                  className='flex-1 bg-red-600 hover:bg-red-700 py-2 rounded transition-colors font-semibold'
                >
                  Send Email
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default HelpCenter;
