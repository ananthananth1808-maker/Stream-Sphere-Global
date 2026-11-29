import React, { useState } from 'react';
import { Mail, Phone, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';

const ContactUs = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await axios.post('http://localhost:3000/api/contact', formData);
      toast.success(response.data.message);
      setFormData({ name: '', email: '', subject: '', message: '' });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to send message. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-6xl mx-auto px-4 py-20'>
        <h1 className='text-4xl md:text-5xl font-bold text-center mb-4'>
          Contact Us
        </h1>
        <p className='text-center text-gray-400 mb-12'>
          We'd love to hear from you. Get in touch with us!
        </p>

        <div className='grid md:grid-cols-2 gap-12'>
          {/* Contact Information */}
          <div>
            <h2 className='text-3xl font-bold mb-8'>Get in Touch</h2>
            
            <div className='space-y-6'>
              <div className='flex items-start space-x-4'>
                <div className='bg-red-600 p-3 rounded-lg'>
                  <Mail className='w-6 h-6' />
                </div>
                <div>
                  <h3 className='text-xl font-semibold mb-1'>Email</h3>
                  <p className='text-gray-400'>abishek1245raj@gmail.com</p>
                  <p className='text-gray-400'>ananthananth1808@gmail.com</p>
                </div>
              </div>

              <div className='flex items-start space-x-4'>
                <div className='bg-red-600 p-3 rounded-lg'>
                  <Phone className='w-6 h-6' />
                </div>
                <div>
                  <h3 className='text-xl font-semibold mb-1'>Phone</h3>
                  <p className='text-gray-400'>+91 7708112357</p>
                  <p className='text-gray-400'>+91 7904295652</p>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className='bg-[#1a1a1a] p-8 rounded-lg'>
            <h2 className='text-3xl font-bold mb-6'>Send us a Message</h2>
            
            <form onSubmit={handleSubmit} className='space-y-6'>
              <div>
                <label className='block text-sm font-medium mb-2'>Name</label>
                <input
                  type='text'
                  name='name'
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className='w-full bg-[#2d2d2d] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-red-600 transition-colors'
                  placeholder='Your name'
                />
              </div>

              <div>
                <label className='block text-sm font-medium mb-2'>Email</label>
                <input
                  type='email'
                  name='email'
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className='w-full bg-[#2d2d2d] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-red-600 transition-colors'
                  placeholder='your.email@example.com'
                />
              </div>

              <div>
                <label className='block text-sm font-medium mb-2'>Subject</label>
                <input
                  type='text'
                  name='subject'
                  value={formData.subject}
                  onChange={handleChange}
                  required
                  className='w-full bg-[#2d2d2d] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-red-600 transition-colors'
                  placeholder='What is this regarding?'
                />
              </div>

              <div>
                <label className='block text-sm font-medium mb-2'>Message</label>
                <textarea
                  name='message'
                  value={formData.message}
                  onChange={handleChange}
                  required
                  rows='5'
                  className='w-full bg-[#2d2d2d] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-red-600 transition-colors'
                  placeholder='Your message...'
                />
              </div>

              <button
                type='submit'
                disabled={isSubmitting}
                className='w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed'
              >
                <Send className='w-5 h-5' />
                <span>{isSubmitting ? 'Sending...' : 'Send Message'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContactUs;
