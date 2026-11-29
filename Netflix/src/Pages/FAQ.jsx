import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQ = () => {
  const [openIndex, setOpenIndex] = useState(null);

  const faqs = [
    {
      question: "What is Stream Sphere?",
      answer: "Stream Sphere is a streaming platform that offers a wide variety of TV shows, movies, and more. Watch anywhere, anytime with AI-powered recommendations tailored just for you."
    },
    {
      question: "How much does Stream Sphere cost?",
      answer: "Stream Sphere offers flexible pricing plans to suit your needs. Plans start from $9.99/month for Basic, $15.99/month for Standard, and $19.99/month for Premium. Cancel anytime with no commitments."
    },
    {
      question: "Where can I watch?",
      answer: "Watch anywhere, anytime. Sign in with your Stream Sphere account to watch instantly on the web, on smart TVs, smartphones, tablets, streaming media players, and game consoles."
    },
    {
      question: "How do I cancel?",
      answer: "Stream Sphere is flexible. There are no pesky contracts and no commitments. You can easily cancel your account online in two clicks. There are no cancellation fees – start or stop your account anytime."
    },
    {
      question: "What can I watch on Stream Sphere?",
      answer: "Stream Sphere has an extensive library of feature films, documentaries, TV shows, anime, and more. Watch as much as you want, anytime you want. Our AI recommendation system helps you discover content you'll love."
    },
    {
      question: "Is Stream Sphere good for kids?",
      answer: "Yes! The Stream Sphere Kids experience is included in your membership to give parents control while kids enjoy family-friendly TV shows and movies in their own space. Kids profiles come with PIN-protected parental controls."
    },
    {
      question: "How does the AI Recommendation feature work?",
      answer: "Our AI-powered recommendation system analyzes your viewing preferences and suggests content tailored to your taste. Simply describe what you want to watch, and our AI will find the perfect match from our extensive library."
    },
    {
      question: "Can I download content to watch offline?",
      answer: "Yes, you can download select titles to watch offline on supported devices. This feature is available on Standard and Premium plans. Downloaded content is available for a limited time based on licensing agreements."
    },
    {
      question: "How many devices can I use?",
      answer: "The number of devices you can use depends on your plan. Basic allows 1 device, Standard allows 2 devices simultaneously, and Premium allows up to 4 devices at the same time."
    },
    {
      question: "What video quality can I expect?",
      answer: "Video quality depends on your plan and internet connection. Basic offers SD quality, Standard offers HD (1080p), and Premium offers Ultra HD (4K) and HDR content where available."
    }
  ];

  const toggleFAQ = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-4xl mx-auto px-4 py-20'>
        <h1 className='text-4xl md:text-5xl font-bold text-center mb-4'>
          Frequently Asked Questions
        </h1>
        <p className='text-center text-gray-400 mb-12'>
          Got questions? We've got answers!
        </p>

        <div className='space-y-3'>
          {faqs.map((faq, index) => (
            <div 
              key={index} 
              className='bg-[#2d2d2d] hover:bg-[#404040] transition-colors'
            >
              <button
                onClick={() => toggleFAQ(index)}
                className='w-full p-6 text-left flex justify-between items-center'
              >
                <span className='text-lg md:text-xl font-medium pr-4'>
                  {faq.question}
                </span>
                <ChevronDown 
                  className={`w-6 h-6 flex-shrink-0 transition-transform duration-300 ${
                    openIndex === index ? 'rotate-180' : ''
                  }`}
                />
              </button>
              
              <div 
                className={`overflow-hidden transition-all duration-300 ${
                  openIndex === index ? 'max-h-96' : 'max-h-0'
                }`}
              >
                <div className='px-6 pb-6 text-lg text-gray-300 border-t border-black'>
                  <p className='pt-4'>{faq.answer}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className='mt-12 text-center'>
          <p className='text-gray-400 mb-4'>
            Still have questions? Contact our support team
          </p>
          <a 
            href='/contact' 
            className='inline-block bg-red-600 hover:bg-red-700 text-white px-8 py-3 rounded transition-colors'
          >
            Contact Support
          </a>
        </div>
      </div>
    </div>
  );
};

export default FAQ;
