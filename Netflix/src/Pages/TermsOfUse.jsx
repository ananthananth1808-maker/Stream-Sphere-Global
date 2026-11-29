import React from 'react';

const TermsOfUse = () => {
  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-4xl mx-auto px-4 py-20'>
        <h1 className='text-4xl md:text-5xl font-bold text-center mb-4'>
          Terms of Use
        </h1>
        <p className='text-center text-gray-400 mb-12'>
          Last updated: February 25, 2026
        </p>

        <div className='space-y-8 text-gray-300'>
          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>1. Acceptance of Terms</h2>
            <p>
              By accessing and using Stream Sphere, you accept and agree to be bound by the terms and provision 
              of this agreement. If you do not agree to these terms, please do not use our service.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>2. Service Description</h2>
            <p>
              Stream Sphere provides a subscription-based streaming service that allows members to access 
              entertainment content over the internet. The service and any content viewed through our service 
              are for your personal and non-commercial use only.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>3. Membership and Billing</h2>
            <p className='mb-4'>
              Your Stream Sphere membership will continue until terminated. To use the service, you must have 
              internet access and provide us with one or more payment methods.
            </p>
            <ul className='list-disc list-inside space-y-2 ml-4'>
              <li>Membership fees are non-refundable</li>
              <li>You may cancel your membership at any time</li>
              <li>We may change our subscription plans and prices upon notice</li>
              <li>Payment is charged at the beginning of each billing cycle</li>
            </ul>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>4. Passwords and Account Access</h2>
            <p>
              You are responsible for maintaining the confidentiality of your account password and for 
              restricting access to your account. You agree to accept responsibility for all activities 
              that occur under your account.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>5. Prohibited Uses</h2>
            <p className='mb-4'>
              You may not:
            </p>
            <ul className='list-disc list-inside space-y-2 ml-4'>
              <li>Share your account credentials with others</li>
              <li>Download or copy content except where explicitly allowed</li>
              <li>Circumvent or disable any content protection mechanisms</li>
              <li>Use the service for any commercial purposes</li>
              <li>Remove any copyright or proprietary notices</li>
            </ul>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>6. Content Availability</h2>
            <p>
              The content available to watch will change from time to time. The quality of streaming may vary 
              based on your internet connection and device capabilities. We do not guarantee the availability 
              of any particular title.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>7. Termination</h2>
            <p>
              We may terminate or restrict your use of our service if you violate these Terms of Use or engage 
              in illegal or fraudulent use of the service.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>8. Disclaimers</h2>
            <p>
              The service is provided "as is" without warranties of any kind. We do not guarantee that the 
              service will be uninterrupted or error-free.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>9. Contact Information</h2>
            <p>
              For questions about these Terms of Use, please contact us at legal@streamsphere.com
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

export default TermsOfUse;
